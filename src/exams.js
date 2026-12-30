export const DEFAULT_EXAM_YEAR = '2027';

export const sections = {
  listening: { name: 'Listening', vietnamese: 'Nghe hiểu', seconds: 45 * 60, count: 100 },
  reading: { name: 'Reading', vietnamese: 'Đọc hiểu', seconds: 75 * 60, count: 100 },
};

export const parts = {
  1: { title: 'Photographs', vietnamese: 'Mô tả hình ảnh', count: 6 },
  2: { title: 'Question–Response', vietnamese: 'Hỏi – đáp', count: 25 },
  3: { title: 'Conversations', vietnamese: 'Hội thoại', count: 39 },
  4: { title: 'Talks', vietnamese: 'Bài nói', count: 30 },
  5: { title: 'Incomplete Sentences', vietnamese: 'Hoàn thành câu', count: 30 },
  6: { title: 'Text Completion', vietnamese: 'Hoàn thành đoạn văn', count: 16 },
  7: { title: 'Reading Comprehension', vietnamese: 'Đọc hiểu văn bản', count: 54 },
};

const demo = {
  id: 'demo-v1',
  title: 'Đề trải nghiệm',
  mode: 'demo',
  archived: true,
  readingSeconds: 300,
  audio: '/media/demo-listening.wav',
  groups: [
    {
      part: 1,
      image: '/media/library-reading.jpg',
      questions: [{ id: 1, options: ['A', 'B', 'C', 'D'], correct: 1 }],
    },
    {
      part: 2,
      questions: [{ id: 2, options: ['A', 'B', 'C'], correct: 0 }],
    },
    {
      part: 3,
      questions: [
        { id: 3, prompt: 'Why is the man calling?', options: ['To book a hotel room', 'To arrange a delivery', 'To report a lost item', 'To cancel a meeting'], correct: 1 },
        { id: 4, prompt: 'When will the package arrive?', options: ['On Monday', 'On Tuesday', 'On Thursday', 'On Friday'], correct: 2 },
        { id: 5, prompt: 'What is the man asked to send?', options: ['A receipt', 'A photograph', 'A price list', 'A street address'], correct: 3 },
      ],
    },
    {
      part: 4,
      questions: [
        { id: 6, prompt: 'Who is the announcement for?', options: ['Museum visitors', 'Train passengers', 'Hotel employees', 'Factory workers'], correct: 0 },
        { id: 7, prompt: 'What is temporarily closed?', options: ['The main entrance', 'The information desk', 'The second-floor gallery', 'The gift shop'], correct: 2 },
        { id: 8, prompt: 'What can listeners pick up for free?', options: ['A postcard', 'A map', 'A ticket', 'A bottle of water'], correct: 1 },
      ],
    },
    {
      part: 5,
      questions: [
        { id: 9, prompt: 'Employees must submit their travel receipts _____ Friday to be reimbursed this month.', options: ['by', 'among', 'along', 'during'], correct: 0 },
        { id: 10, prompt: 'The new meeting rooms are _____ equipped with video conferencing tools.', options: ['complete', 'completion', 'completely', 'completes'], correct: 2 },
      ],
    },
    {
      part: 6,
      passages: [{
        title: 'A temporary change to the café schedule',
        paragraphs: ['The Harbor Street Café will close at 2 P.M. this Wednesday while our staff installs a new oven.', 'We expect to reopen at our _____ (11) time of 7 A.M. on Thursday. Thank you for your patience.'],
      }],
      questions: [{ id: 11, prompt: 'Choose the word that best completes blank (11).', options: ['relative', 'usual', 'former', 'open'], correct: 1 }],
    },
    {
      part: 7,
      passages: [{
        title: 'Bicycle workshop rescheduled',
        paragraphs: ['To: Saturday workshop participants\nFrom: Willow Community Center', 'Because of work on the center’s parking area, this Saturday’s bicycle repair workshop will be held at the Oak Street Library. The workshop will still begin at 10 A.M.', 'Please bring your bicycle and a small hand pump. If you cannot attend at the new location, reply to this message by Thursday and we will move your booking to next month’s session.'],
      }],
      questions: [{ id: 12, prompt: 'What has changed about the workshop?', options: ['Its location', 'Its starting time', 'The equipment required', 'The registration cost'], correct: 0 }],
    },
  ],
};

export async function loadCatalog(fetchFile = fetch) {
  const response = await fetchFile('/exams/demo-timing.json');
  if (!response.ok) throw new Error('Không tải được mốc phát của đề trải nghiệm.');
  const { duration, starts } = await response.json();
  const sample = prepareExam({
    ...demo,
    listeningSeconds: Math.ceil(duration),
    groups: demo.groups.map((group, index) => index < starts.length ? { ...group, start: starts[index] } : group),
  });

  const catalog = await fetchFile('/exams/catalog.json');
  if (!catalog.ok) throw new Error('Không tải được danh sách đề thi.');
  const entries = await catalog.json();
  const results = await Promise.allSettled(entries.map(async (file) => {
    const response = await fetchFile(`/exams/${encodeURIComponent(file)}`);
    if (!response.ok) throw new Error(`Không tải được ${file}.`);
    const data = await response.json();
    return prepareExam({ ...data, mode: 'full', listeningSeconds: Math.ceil(data.audioDuration ?? sections.listening.seconds), readingSeconds: sections.reading.seconds });
  }));
  const exams = [sample];
  const errors = [];
  for (const result of results) {
    if (result.status === 'rejected') errors.push(result.reason.message);
    else if (exams.some((exam) => exam.id === result.value.id)) errors.push(`Mã đề bị trùng: ${result.value.id}`);
    else exams.push(result.value);
  }
  return { exams, errors };
}

export function prepareExam(exam) {
  const valid = (condition, message) => {
    if (!condition) throw new Error(`${exam.title || exam.id || 'Đề thi'}: ${message}`);
  };
  const isText = (value) => typeof value === 'string' && value.trim().length > 0;
  const mediaPath = (value) => isText(value) && /^\/(?!\/)[^?#]+$/.test(value);
  valid(isText(exam.id) && isText(exam.title), 'cần mã và tên đề.');
  valid(mediaPath(exam.audio), 'cần đường dẫn audio trong thư mục public.');
  valid(Number.isInteger(exam.listeningSeconds) && exam.listeningSeconds > 0 && Number.isInteger(exam.readingSeconds) && exam.readingSeconds > 0, 'thời lượng không hợp lệ.');
  valid(Array.isArray(exam.groups), 'cần danh sách nhóm câu hỏi.');
  const listening = [];
  const reading = [];
  const counts = Object.fromEntries(Object.keys(parts).map((part) => [part, 0]));
  let previousPart = 0;
  let nextId = 1;
  let previousStart = -1;
  let previousEnd = -1;

  for (const group of exam.groups) {
    valid(Number.isInteger(group.part) && parts[group.part] && group.part >= previousPart, 'sắp xếp các nhóm theo Part 1–7.');
    previousPart = group.part;
    valid(Array.isArray(group.questions) && group.questions.length > 0, 'nhóm câu hỏi trống.');
    if (group.image !== undefined || group.part === 1) valid(mediaPath(group.image), `ảnh ở câu ${nextId} không hợp lệ.`);
    if (group.passages !== undefined || group.part >= 6) {
      valid(Array.isArray(group.passages) && group.passages.length > 0 && group.passages.every((passage) =>
        (passage.image === undefined || mediaPath(passage.image)) &&
        (passage.paragraphs === undefined || (Array.isArray(passage.paragraphs) && passage.paragraphs.every(isText))) &&
        (passage.image || passage.paragraphs?.length)), `ngữ liệu ở câu ${nextId} không hợp lệ.`);
    }
    if (group.part <= 4) {
      valid(Number.isFinite(group.start) && group.start >= 0 && group.start < exam.listeningSeconds && group.start > previousStart, `mốc audio ở câu ${nextId} không hợp lệ.`);
      if (exam.mode === 'full') {
        valid(Number.isFinite(group.end) && group.end > group.start && group.end <= (exam.audioDuration ?? exam.listeningSeconds) && group.start >= previousEnd, `mốc kết thúc audio ở câu ${nextId} không hợp lệ hoặc chồng lấn.`);
        previousEnd = group.end;
      }
      previousStart = group.start;
      const groupSize = group.part <= 2 ? 1 : 3;
      valid(group.questions.length === groupSize, `Part ${group.part} cần ${groupSize} câu mỗi nhóm.`);
      listening.push(group);
    } else {
      reading.push(group);
    }
    for (const question of group.questions) {
      valid(question.id === nextId, `câu hỏi cần đánh số liên tục, đang thiếu câu ${nextId}.`);
      const size = group.part === 2 ? 3 : 4;
      valid(Array.isArray(question.options) && question.options.length === size && question.options.every(isText), `câu ${nextId} cần ${size} lựa chọn.`);
      valid(Number.isInteger(question.correct) && question.correct >= 0 && question.correct < size, `đáp án câu ${nextId} không hợp lệ.`);
      valid(group.part <= 2 || isText(question.prompt), `thiếu nội dung câu ${nextId}.`);
      counts[group.part]++;
      nextId++;
    }
  }
  const questions = (groups) => groups.flatMap((group) => group.questions.map((question) => ({ ...question, part: group.part })));
  valid(Object.values(counts).every((count) => count > 0), 'cần đủ 7 Part.');
  if (exam.mode === 'full') {
    for (const [id, part] of Object.entries(parts)) valid(counts[id] === part.count, `Part ${id} cần ${part.count} câu.`);
  }
  return { ...exam, listening, reading, listeningQuestions: questions(listening), readingQuestions: questions(reading), counts };
}
