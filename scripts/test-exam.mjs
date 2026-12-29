import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { paperExams } from '../src/paper-exam.js';
import { preparePaperContent } from '../src/paper-content.js';
import { listeningTiming } from '../src/listening-timing.js';
import { newAttempt, groupAt, beginReading, advanceTime, estimatedSectionScore } from '../src/session.js';
import { examScreen, readingReviewBody, resultQuestionBody, resultQuestionStatus, resultScreen } from '../src/views.js';

const account = { username: 'test-local', role: 'user', allowed: true };
const partCounts = [6,25,39,30,30,16,54];

for (const [i, raw] of paperExams.entries()) {
  test(raw.title + ': audio, timeline, exam rules and results', async () => {
    // Verify the actual audio, rather than relying on the name or size alone.
    const sha = createHash('sha256');
    for await (const chunk of createReadStream(new URL('../public/local-exam/test-' + (i + 1) + '.mp3', import.meta.url))) sha.update(chunk);
    assert.equal(sha.digest('hex'), listeningTiming[raw.id].sha256);
    const data = JSON.parse(await readFile(new URL('../public/local-exam/test-' + (i + 1) + '-assets/content.json', import.meta.url), 'utf8'));
    const exam = preparePaperContent(raw, data);
    assert.equal(exam.paper, false);
    assert.equal(exam.manualListening, false);
    assert.equal(exam.readingSeconds, 4500);
    assert.equal(exam.listening.length, 54);
    assert.equal(exam.listeningQuestions.length, 100);
    assert.equal(exam.readingQuestions.length, 100);
    const all = [...exam.listeningQuestions, ...exam.readingQuestions];
    assert.deepEqual(all.map(q => q.id), Array.from({length:200},(_,index)=>index+1));
    for (const [index, count] of partCounts.entries()) assert.equal(all.filter(q => q.part === index + 1).length, count);
    for (const q of all) {
      assert.equal(q.options.length, q.part === 2 ? 3 : 4);
      assert.ok(q.correct >= 0 && q.correct < q.options.length);
    }
    const start = 1000000;
    const attempt = newAttempt(exam, account.username, start);
    const screen = (state, group) => examScreen({ exam, attempt: state, group, seconds: 100, volume: .55, audioStatus: 'playing', readingReview: false });
    assert.equal(groupAt(exam.listening, 0), null);
    assert.equal(groupAt(exam.listening, exam.audioDuration), null);
    for (const [index, g] of exam.listening.entries()) {
      assert.equal(groupAt(exam.listening, g.start), g);
      assert.equal(groupAt(exam.listening, g.end - 0.001), g);
      assert.equal(g.questions.length, g.part <= 2 ? 1 : 3);
      if (index && g.start > exam.listening[index-1].end) {
        assert.equal(groupAt(exam.listening, (g.start + exam.listening[index-1].end) / 2), null);
      }
      const html = screen(attempt, g);
      assert.equal((html.match(/<fieldset class="question"/g) || []).length, g.questions.length);
      assert.ok(!html.includes('data-action="jump"'));
      assert.ok(!html.includes('data-action="confirm-submit"'));
      assert.ok(!html.includes('data-action="test-reading"'));
      assert.ok(html.includes('data-volume'));
      assert.ok(!html.includes('Mở PDF'));
    }
    const listeningStore = { active: attempt, history: [] };
    assert.equal(advanceTime(listeningStore, exam, attempt.deadline + 30_000), listeningStore,
      'slow playback must not switch to Reading by wall-clock deadline');
    const ended = start + exam.listeningSeconds * 1000 + 30_000;
    const reading = beginReading(attempt, exam, ended);
    assert.equal(reading.deadline, ended + 4_500_000);
    const question = exam.reading.find(g => g.part === 6);
    const selected = { ...reading, readingPosition: question.questions[0].id, answers: { 101: all[100].correct }, marked: { 131: true } };
    const html = screen(selected, question);
    assert.ok(html.includes('split-question'));
    assert.ok(html.includes('data-action="jump"'));
    assert.ok(html.includes('data-action="mark"'));
    assert.ok(html.includes('data-action="confirm-submit"'));
    const review = readingReviewBody(exam, selected, 'marked');
    assert.equal((review.match(/data-action="review-jump"/g) || []).length, 1);
    assert.ok(review.includes('data-id="131"'));
    assert.equal((readingReviewBody(exam, selected, 'blank').match(/data-action="review-jump"/g) || []).length, 99);
    const readingStore = { active: selected, history: [] };
    assert.equal(advanceTime(readingStore, exam, reading.deadline-1), readingStore);
    const result = advanceTime(readingStore, exam, reading.deadline);
    assert.equal(result.active, null);
    assert.equal(result.history[0].reason, 'timeout');
    assert.equal(result.history[0].questions.length, 200);
    assert.equal(result.history[0].reading.correct, 1);
    const score = result.history[0];
    const resultHtml = resultScreen(score, false, account);
    assert.ok(resultHtml.includes('Điểm TOEIC ước tính'));
    assert.equal((resultHtml.match(/data-action="result-question"/g) || []).length, 200);
    assert.match(resultHtml, /class="result-cell result-correct" data-action="result-question" data-id="101"/);
    assert.match(resultHtml, /class="result-cell result-blank" data-action="result-question" data-id="1"/);
    assert.equal((resultScreen(score, true, account).match(/data-action="result-question"/g) || []).length, 199);
    assert.ok(resultQuestionBody(score, 1, exam).includes(exam.listening[0].image));
    assert.ok(resultQuestionBody(score, 131, exam).includes(exam.reading.find(g => g.part === 6).passages[0].image));
    assert.match(resultQuestionBody(score, 101, exam), /Bạn chọn · Đúng/);
    const wrong = { ...score, questions: score.questions.map(q => q.id === 101 ? { ...q, selected: (q.correct + 1) % 4 } : q) };
    assert.match(resultScreen(wrong, true, account), /class="result-cell result-wrong" data-action="result-question" data-id="101"/);
    assert.match(resultQuestionBody(wrong, 101, exam), /class="result-answer-option result-wrong"/);
    assert.equal(resultQuestionStatus({ selected: null, correct: null }), 'blank');
    const old = { ...score, questions: score.questions.map(q => q.id === 101 ? { ...q, prompt: '', options: ['A','B','C','D'] } : q) };
    assert.ok(resultQuestionBody(old, 101, exam).includes('result-question-prompt" lang="en"'));
    assert.equal(resultQuestionBody(score, 201, exam), '');
  });
}

test('Estimated score never claims the official ETS conversion', () => {
  assert.equal(estimatedSectionScore({ correct: 0, total: 100 }), 5);
  assert.equal(estimatedSectionScore({ correct: 100, total: 100 }), 495);
  assert.equal(estimatedSectionScore({ correct: 50, total: 100 }), 250);
  assert.equal(estimatedSectionScore({ correct: 10, total: 10 }), null);
});
