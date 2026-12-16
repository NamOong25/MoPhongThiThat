const imageUrl = (directory, name) => {
  if (typeof name !== 'string' || !/^[a-z0-9-]+\.jpg$/.test(name)) throw new Error('Tên ảnh không hợp lệ.');
  return directory + name;
};

export async function loadPaperContent(exam) {
  try {
    const response = await fetch(`${exam.assets}content.json`);
    if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) return exam;
    return preparePaperContent(exam, await response.json());
  } catch (error) {
    console.warn(`Không mở được bản văn bản của ${exam.title}:`, error.message);
    return exam;
  }
}

export function preparePaperContent(exam, { questions, passages, visuals }) {
  const renderGroups = (groups) => groups.map((group) => {
    const id = group.questions[0].id;
    const image = visuals[id];
    if (group.part === 1 && !image) throw new Error(`Thiếu ảnh câu ${id}.`);
    if (group.part >= 6 && !passages[id]?.length) throw new Error(`Thiếu văn bản câu ${id}.`);
    return {
      ...group,
      image: image ? imageUrl(exam.assets, image) : undefined,
      imageAlt: group.part === 1 ? `Ảnh của câu ${id}` : `Hình đi kèm nhóm câu ${id}–${group.questions.at(-1).id}`,
      passages: passages[id]?.map((passage) => ({ ...passage, image: passage.image ? imageUrl(exam.assets, passage.image) : undefined })),
      questions: group.questions.map((question) => {
        if (group.part <= 2) return question;
        const content = questions[question.id];
        if (!content?.prompt?.trim() || content.options?.length !== 4 || content.options.some((option) => !option?.trim())) {
          throw new Error(`Thiếu nội dung câu ${question.id}.`);
        }
        return { ...question, prompt: content.prompt, options: content.options };
      }),
    };
  });
  const listening = renderGroups(exam.listening);
  const reading = renderGroups(exam.reading);
  return {
    ...exam, paper: false, listening, reading,
    listeningQuestions: listening.flatMap(({ questions }) => questions),
    readingQuestions: reading.flatMap(({ questions }) => questions),
  };
}
