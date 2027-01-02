const common = new Set(('a an the i me you he she we us they it my your our his her their this these that those ' +
  'to of by at for in on so and or but as if from out with is are am was were be been being have has had ' +
  'how where who why what which when does did do can could would should will may some any there here').split(' '));

// Keep the same holes on replay, reload and review. Prefer content words,
// avoid neighboring blanks, and keep proper nouns and codes as context.
export function gapsFor(text) {
  const words = [...text.matchAll(/[\p{L}\d]+(?:['’\-][\p{L}\d]+)*/gu)];
  const candidates = words.map(({ 0: answer, index }, position) => {
    const lower = answer.toLowerCase();
    const plain = /^[a-z]+$/i.test(answer);
    const score = Math.min(8, answer.length) - 6 * common.has(lower)
      - 5 * (position === 0 && words.length > 2)
      - 6 * !plain - 16 * (position > 0 && /^[A-Z]/.test(answer))
      - 12 * /\d/.test(answer) - 4 * (answer.length < 3);
    return { answer, index, position, score };
  });
  const count = Math.min(4, Math.max(1, Math.round(words.length / 5)));
  const result = [];
  for (let i = 0; i < count; i++) {
    const center = (i + .5) * words.length / count - .5;
    const rank = word => word.score - Math.abs(word.position - center) * 1.1;
    const best = candidates
      .filter(word => result.every(p => Math.abs(word.position - p.position) > 1 &&
        word.answer.toLowerCase() !== p.answer.toLowerCase()))
      .sort((a,b) => rank(b) - rank(a))[0];
    if (!best || (result.length && best.score <= 0)) break;
    result.push(best);
  }
  return result.sort((a,b) => a.index - b.index);
}
