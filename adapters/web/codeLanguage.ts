// 언어 이름을 본문에서 추측하지 않는다. 코드 경계를 새로 만들 수 있는 공백과 백틱도 허용하지 않는다.
export function codeLanguage(value: string | null | undefined) {
  const label = value?.trim();
  return label && /^[a-zA-Z0-9][a-zA-Z0-9_+#.-]{0,63}$/.test(label) ? label : '';
}

export function readCodeLanguage(node: Element) {
  const block = node.closest('code-block');
  for (const element of [node, node.closest('pre'), block]) {
    if (!element) continue;
    const explicit =
      codeLanguage(element.getAttribute('data-language')) ||
      codeLanguage(element.getAttribute('data-lang'));
    if (explicit) return explicit;
    for (const name of element.classList) {
      const language = codeLanguage(/^(?:language|lang)-(.+)$/.exec(name)?.[1]);
      if (language) return language;
    }
  }
  return codeLanguage(
    block?.querySelector('.code-block-decoration span, .code-block-language')?.textContent,
  );
}
