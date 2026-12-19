import { memberNames } from '@/shared/memberNames';
import { members, type Room } from '@/shared/protocol';

function participantStatus(peer: Room['peers'][string] | undefined, speaking: boolean) {
  if (speaking) return '응답 중';
  if (!peer) return '연결 대기';
  if (peer.error) return peer.error;
  return peer.ready ? '중계 연결됨' : '탭 준비 중';
}

export function createRoster(room: Room) {
  const names = memberNames(room.peers);
  const participants = members.map((member) => {
    const peer = room.peers[member];
    const speaking = room.active.includes(member);
    return {
      member,
      name: names[member],
      label: peer?.model ?? names[member],
      hasPeer: Boolean(peer),
      hasTab: Boolean(peer || room.checkTab?.includes(member)),
      opening: Boolean(room.opening?.includes(member)),
      speaking,
      connected: speaking || Boolean(peer?.ready),
      available: !speaking && Boolean(peer?.ready),
      status: participantStatus(peer, speaking),
    };
  });
  const connected = participants
    .filter((person) => person.connected)
    .map((person) => person.member);
  const ready = participants.filter((person) => person.available).map((person) => person.member);
  return { names, participants, connected, ready };
}

export type Roster = ReturnType<typeof createRoster>;
