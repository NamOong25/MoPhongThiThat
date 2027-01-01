import { readFile } from 'node:fs/promises';
import { accountData } from '../server/account-data.js';
import { readSession, validUserSession } from './access.js';

const parts = new Set(['listening', 'part5', 'part6', 'part7']);
export default async function solution(request, response) {
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  const fail = (status, message) => {
    response.statusCode = status;
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.end(message);
  };
  try {
    if (!['GET', 'HEAD'].includes(request.method)) return fail(405, 'Chỉ hỗ trợ GET và HEAD.');
    const secret = process.env.TOEIC_SESSION_SECRET;
    if (!secret || secret.length < 32) return fail(503, 'Máy chủ chưa cấu hình phiên đăng nhập.');
    const session = readSession(request, secret);
    if (!session || session.role !== 'user') return fail(401, 'Hãy đăng nhập để xem lời giải.');
    const url = new URL(request.url, 'http://localhost');
    const attempt = url.searchParams.get('attempt');
    const part = url.searchParams.get('part');
    if (!/^[a-f0-9-]{36}$/i.test(attempt || '') || !parts.has(part)) return fail(400, 'Yêu cầu không hợp lệ.');
    const data = accountData();
    if (!await validUserSession(data, session)) return fail(401, 'Tài khoản không còn hợp lệ. Hãy đăng nhập lại.');
    if (await data.get('users', session.username) !== 'allowed') return fail(403, 'Bạn chưa có quyền xem lời giải.');
    const record = await data.get(`history:${session.username}`, attempt);
    if (!record) return fail(404, 'Chưa có bài thi đã nộp hoặc bài thi chưa đồng bộ.');
    const result = JSON.parse(record);
    const match = /^ets-2027-test-(10|[1-9])$/.exec(result.examId);
    if (!match || result.id !== attempt || !result.endedAt) return fail(404, 'Không tìm thấy lời giải của bài thi này.');
    const pdf = await readFile(new URL(`../solution-files/ets-2027/test-${match[1]}/${part}.pdf`, import.meta.url));
    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', `inline; filename="ETS-2027-Test-${match[1]}-${part}.pdf"`);
    response.setHeader('Content-Length', pdf.length);
    return response.end(request.method === 'HEAD' ? undefined : pdf);
  } catch (error) {
    return fail(error.code === 'ENOENT' ? 404 : 503, 'Chưa mở được lời giải PDF. Hãy thử lại.');
  }
}
