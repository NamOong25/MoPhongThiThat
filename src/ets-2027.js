import { ets2027Data } from './ets-2027-data.js';

export const ets2027Exams = ets2027Data.map(exam => ({
  ...exam,
  listeningQuestions: exam.listening.flatMap(({ questions }) => questions),
  readingQuestions: exam.reading.flatMap(({ questions }) => questions),
}));
