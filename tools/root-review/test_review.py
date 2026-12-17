import json
import subprocess
import unittest
from unittest.mock import patch

import review

SHA = 'a' * 40
SINCE = '2026-01-01T00:00:00Z'
PR = {'state': 'open', 'number': 7, 'draft': False, 'created_at': '2026-02-01T00:00:00Z',
      'head': {'sha': SHA}, 'base': {'sha': 'base'}, 'user': {'login': 'yuncic'},
      'title': '테스트', 'body': 'Closes #1'}
FILES = [{'filename': 'turn.ts', 'patch': '@@ -4,2 +4,2 @@\n unchanged\n-old\n+new'}]
RESULT = {'verified': True, 'summary': '검증 결과', 'comments': []}


class ReviewTest(unittest.TestCase):
    def test_usage_does_not_double_count_or_log_messages(self):
        events = [
            {'type': 'item.completed', 'item': 'private'},
            {'type': 'turn.completed', 'usage': {'input_tokens': 10, 'cached_input_tokens': 6,
                                                'output_tokens': 4, 'reasoning_output_tokens': 2}},
            {'type': 'turn.completed', 'usage': {'input_tokens': 3, 'output_tokens': 1}},
        ]
        process = subprocess.CompletedProcess([], 0, stdout='\n'.join(map(json.dumps, events)))
        with patch('builtins.print') as output:
            review.log_usage({'number': 7, 'sha': SHA}, process)
        line = output.call_args.args[0]
        self.assertNotIn('private', line)
        record = json.loads(line)
        self.assertEqual(record['model'], 'gpt-5.6-luna')
        self.assertEqual(record['usage']['total_tokens'], 18)
        self.assertEqual(record['usage']['cached_input_tokens'], 6)

    def test_timeout_without_usage(self):
        with patch('builtins.print') as output:
            review.log_usage({'number': 7, 'sha': SHA}, subprocess.TimeoutExpired([], 480))
        self.assertIsNone(json.loads(output.call_args.args[0])['usage'])

    def test_scope(self):
        self.assertTrue(review.eligible(PR, SINCE))
        for change in [{'draft': True}, {'user': {'login': 'other'}},
                       {'created_at': SINCE}, {'state': 'closed'}]:
            self.assertFalse(review.eligible(PR | change, SINCE))

    def test_inline(self):
        comment = dict(path='turn.ts', line=5, level='P1', body='재현 조건')
        result = RESULT | {'comments': [comment]}
        payload = review.build_review(SHA, FILES, result, True)
        self.assertEqual(payload['event'], 'COMMENT')
        self.assertEqual(payload['comments'][0]['side'], 'RIGHT')
        self.assertNotIn(review.RECOMMEND, payload['body'])
        comment['line'] = 4
        with self.assertRaises(ValueError):
            review.build_review(SHA, FILES, result, True)

    def test_review_and_replay(self):
        reviews = []
        latest = PR | {'head': {'sha': 'new'}}
        requirements = '완료 조건'

        def fake_api(path, token=None, payload=None):
            if payload:
                self.assertEqual(path, 'pulls/7/reviews')
                reviews.append(payload | {'user': {'login': review.BOT}})
                return {}
            return {'pulls/7': latest, 'issues/1': {'body': requirements},
                    f'commits/{SHA}/check-runs?per_page=100': {'check_runs': [], 'total_count': 0},
                    f'commits/{SHA}/status': {'total_count': 1, 'state': 'success'}}[path]

        def fake_pages(path, token):
            return {'pulls/7/reviews': reviews, 'pulls/7/files': FILES}.get(path, [])

        with patch.object(review, 'api', fake_api), patch.object(review, 'pages', fake_pages), \
                patch.object(review, 'evaluate', return_value=RESULT) as evaluate:
            self.assertFalse(review.review(PR, SINCE, 'test'))
            self.assertFalse(reviews)
            latest = PR | {'body': 'Closes #2'}
            self.assertFalse(review.review(PR, SINCE, 'test'))
            latest = PR
            def edit_issue(context):
                nonlocal requirements
                requirements = '수정된 완료 조건'
                return RESULT

            with patch.object(review, 'evaluate', side_effect=edit_issue):
                self.assertFalse(review.review(PR, SINCE, 'test'))
                self.assertFalse(reviews)
            with patch.object(review, 'checks_for', side_effect=[
                    {'runs': [], 'run_count': 0, 'status_count': 1, 'state': 'success'},
                    {'state': 'pending'}]):
                self.assertFalse(review.review(PR, SINCE, 'test'))
                self.assertFalse(reviews)
            for _ in range(2):
                self.assertTrue(review.review(PR, SINCE, 'test'))
            self.assertEqual(len(reviews), 1)
            self.assertEqual(evaluate.call_count, 4)
            self.assertIn(review.RECOMMEND, reviews[0]['body'])
            reviews[0]['user'] = PR['user']
            self.assertTrue(review.review(PR, SINCE, 'test'))
            self.assertEqual(len(reviews), 1)

    def test_app_grant_is_scoped_to_mojong(self):
        installation = {'id': 123, 'app_id': review.APP_ID, 'account': {'login': 'yuncic'}}
        with patch.object(review, 'DATA') as data, patch.object(review.subprocess, 'run') as sign, \
                patch.object(review, 'request', side_effect=[installation, {'token': 'test'}]) as request:
            key = data.__truediv__.return_value
            key.is_symlink.return_value = False
            key.stat.return_value.st_mode = 0o600
            sign.return_value.stdout = b'signature'
            self.assertEqual(review.credential(), 'test')
            path, _, grant = request.call_args.args
            self.assertEqual(path, 'app/installations/123/access_tokens')
            self.assertEqual(grant['repositories'], ['mojong'])
            self.assertEqual(grant['permissions'], {
                'issues': 'read', 'checks': 'read', 'statuses': 'read', 'pull_requests': 'write'})

    def test_checks_must_exist_and_pass(self):
        checks = dict(runs=[], run_count=0, status_count=0, state=None)
        self.assertFalse(review.passed(checks))
        for outcome in ['success', 'failure', 'cancelled']:
            run = dict(status='completed', conclusion=outcome)
            self.assertEqual(review.passed(checks | dict(runs=[run], run_count=1)),
                             outcome == 'success')

    def test_prior_comment_keeps_location_and_thread(self):
        comment = dict(id=23, body='P1', path='turn.ts', original_line=5,
                       original_commit_id='old', in_reply_to_id=20)
        self.assertEqual(review.discussion_entry(comment), comment | {'author': None})

    def test_missing_evidence(self):
        for verified, evidence in [(True, False), (False, True)]:
            result = RESULT | {'verified': verified}
            payload = review.build_review(SHA, FILES, result, evidence)
            self.assertNotIn(review.RECOMMEND, payload['body'])

    def test_reserved_recommendation(self):
        comment = dict(path='turn.ts', line=5, level='P1', body=review.RECOMMEND)
        for change in [{'summary': review.RECOMMEND}, {'comments': [comment]}]:
            with self.assertRaises(ValueError):
                review.build_review(SHA, FILES, RESULT | change, False)
