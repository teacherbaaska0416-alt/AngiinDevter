import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  GraduationCap,
  Users,
  BookOpen,
  Keyboard,
  ClipboardList,
  Trophy,
  Swords,
  PencilLine,
  Plus,
  Trash2,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  XCircle,
  LogIn,
  School,
  Copy,
  Check,
  FileSpreadsheet,
  Download,
  FileText,
  Presentation,
  Image as ImageIcon,
  Clock,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Bell,
  RotateCcw,
  ZoomIn,
  X,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Camera,
  LayoutDashboard,
  Folder,
  FolderPlus,
  Layers,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Undo2,
  Redo2,
  Superscript,
  Subscript,
  Sigma,
} from "lucide-react";
import katex from "katex";
import * as XLSX from "xlsx";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { supabase, isSupabaseConfigured } from "./supabaseClient";
import TypingCourse, { TypingCourseWindow, TypingEditor } from "./TypingCourse.jsx";
import TulaanPage, { StudentBattleScreen } from "./Tulaan.jsx";
import { TYPING_LESSONS, mergeTypingLessons } from "./typingCourse.js";

GlobalWorkerOptions.workerSrc = pdfWorker;

const LETTERS = ["А", "Б", "В", "Г", "Д", "Е"];
const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const CLASS_SECTIONS = ["А", "Б", "В", "Г", "Д", "Е"];

const LAST_NAME_HEADERS = ["овог", "surname", "last name", "lastname", "family name"];
const FIRST_NAME_HEADERS = ["өөрийн нэр", "given name", "first name", "firstname", "нэр"];
const FULL_NAME_HEADERS = ["овог нэр", "сурагчийн нэр", "сурагч", "full name", "fullname", "student name", "student"];
const NO_HEADERS = ["№", "но", "no", "дугаар", "дэс", "дэс дугаар", "number", "student_no", "student no", "#"];

const CYR_TO_LAT = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z",
  и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", ө: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ү: "u", ф: "f", х: "kh", ц: "ts", ч: "ch",
  ш: "sh", щ: "sh", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

const LESSON_FILE_MAX = 50 * 1024 * 1024;

function lessonPresentationMeta(file) {
  const lower = String(file?.name || "").toLowerCase();
  if (lower.endsWith(".pptx")) {
    return {
      ext: "pptx",
      contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };
  }
  if (lower.endsWith(".ppt")) {
    return { ext: "ppt", contentType: "application/vnd.ms-powerpoint" };
  }
  return null;
}

function officeEmbedUrl(fileUrl) {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`;
}

function officeViewUrl(fileUrl) {
  return `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(fileUrl)}`;
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeJoinCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function normalizeHeader(h) {
  return String(h ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function findColumnKey(keys, candidates) {
  const normalized = keys
    .map((k) => ({ raw: k, norm: normalizeHeader(k) }))
    .filter((k) => !/нэвтрэх|эцэг|username|login|email|и-?мэйл|имэйл/.test(k.norm));
  for (const cand of candidates) {
    const hit = normalized.find((k) => k.norm === cand);
    if (hit) return hit.raw;
  }
  for (const cand of candidates) {
    const hit = normalized.find((k) => k.norm.includes(cand));
    if (hit) return hit.raw;
  }
  return null;
}

function slugifyMn(text) {
  const s = String(text || "")
    .trim()
    .toLowerCase()
    .split("")
    .map((ch) => {
      if (CYR_TO_LAT[ch] != null) return CYR_TO_LAT[ch];
      if (/[a-z0-9]/.test(ch)) return ch;
      return "";
    })
    .join("");
  return s || "x";
}

/** 7А-12 → 7a-12 ; давхвал овог нэмнэ (7a-12-bat). Арын 2, 3 гэж нэмэхгүй. */
function makeUsername(lastName, firstName, existingUsernames, extras = {}) {
  const taken = new Set([...(existingUsernames || [])].map((u) => String(u).toLowerCase()));
  const cls = slugifyMn(String(extras.className || "").replace(/\s+/g, "")).replace(/[^a-z0-9]/g, "") || "angi";
  const no = Number(extras.studentNo) > 0 ? String(Math.floor(Number(extras.studentNo))) : "";
  const last = slugifyMn(lastName);
  const first = slugifyMn(firstName);
  const candidates = [
    no ? `${cls}-${no}` : null,
    no ? `${cls}-${no}-${last}` : null,
    `${cls}-${last}-${first}`,
    no ? `${cls}-${no}-${last}-${first}` : null,
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  let token = makeJoinCode().slice(0, 3).toLowerCase();
  let candidate = `${cls}-${no || last}-${token}`;
  while (taken.has(candidate.toLowerCase())) {
    token = makeJoinCode().slice(0, 4).toLowerCase();
    candidate = `${cls}-${no || last}-${token}`;
  }
  return candidate;
}

function studentErrorText(error) {
  return `${error?.code || ""} ${error?.message || ""} ${error?.details || ""} ${error?.hint || ""}`;
}

function studentTableMissing(error) {
  const msg = studentErrorText(error);
  return error?.code === "42P01" || /relation ["']?students["']? does not exist/i.test(msg);
}

function studentColumnsMissing(error) {
  const msg = studentErrorText(error);
  if (error?.code === "PGRST204") return true;
  if (/schema cache/i.test(msg)) return true;
  return /could not find the '[^']+' column/i.test(msg);
}

function missingStudentColumn(error) {
  const msg = error?.message || "";
  const m = msg.match(/Could not find the '([^']+)' column/i) || msg.match(/column "([^"]+)" of relation/i);
  return m ? m[1] : null;
}

const STUDENT_OPTIONAL_COLUMNS = ["student_no", "first_name", "last_name", "username"];

async function insertStudentFlexible(client, row, usernamePool, meta = {}) {
  const payload = { ...row };
  const pool = [...(usernamePool || [])];
  const usernameOpts = { studentNo: row.student_no, className: meta.className };
  for (let i = 0; i < 30; i += 1) {
    const { data, error } = await client.from("students").insert(payload).select().single();
    if (!error) return { data };
    if (studentUsernameTaken(error) && payload.username) {
      pool.push(payload.username);
      payload.username = makeUsername(row.last_name || "", row.first_name || "", pool, usernameOpts);
      pool.push(payload.username);
      continue;
    }
    if (error?.code === "23505") return { skipped: true };
    if (error?.code === "23502" && /(last_name|first_name|username)/i.test(studentErrorText(error))) {
      return { error, cacheStale: true };
    }
    const col = missingStudentColumn(error);
    if (col && Object.prototype.hasOwnProperty.call(payload, col)) {
      delete payload[col];
      continue;
    }
    if (studentColumnsMissing(error)) {
      const next = STUDENT_OPTIONAL_COLUMNS.find((k) => Object.prototype.hasOwnProperty.call(payload, k));
      if (next) {
        delete payload[next];
        continue;
      }
    }
    return { error };
  }
  return { error: { message: "insert failed" } };
}

function studentUsernameTaken(error) {
  const msg = studentErrorText(error);
  return error?.code === "23505" && /username/i.test(msg);
}

function studentNameTaken(error) {
  const msg = studentErrorText(error);
  return error?.code === "23505" && /(last_name|first_name|class_name|class_id_name)/i.test(msg);
}

function studentSchemaHelp() {
  return "Сурагчийн багана олдсонгүй эсвэл schema cache хуучирсан байна. Supabase SQL Editor-т supabase-students-v2.sql-ийг Run хийгээд хэдэн секунд хүлээнэ үү.";
}

function fullStudentName(lastName, firstName) {
  return `${String(lastName || "").trim()} ${String(firstName || "").trim()}`.trim();
}

function splitFullStudentName(raw) {
  const parts = String(raw || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return { lastName: parts[0], firstName: parts.slice(1).join(" ") };
  if (parts.length === 1) return { lastName: "Овог", firstName: parts[0] };
  return { lastName: "", firstName: "" };
}

function isFullNameHeader(key) {
  const n = normalizeHeader(key);
  return FULL_NAME_HEADERS.some((h) => n === h || n.includes(h)) || (n.includes("овог") && n.includes("нэр"));
}

function studentDisplayName(student) {
  if (!student) return "";
  const fromParts = fullStudentName(student.lastName, student.firstName);
  if (fromParts && student.lastName && student.lastName !== "Овог") return fromParts;
  return student.name || fromParts || student.username || "";
}

function sortStudents(list) {
  return [...list].sort(
    (a, b) =>
      (a.studentNo ?? 9999) - (b.studentNo ?? 9999) ||
      (a.lastName || "").localeCompare(b.lastName || "", "mn") ||
      (a.firstName || "").localeCompare(b.firstName || "", "mn")
  );
}

/** Excel мөрүүдээс: [{ lastName, firstName, studentNo }] */
function parseStudentsFromSheet(rows) {
  if (!rows?.length) return [];
  const keys = Object.keys(rows[0] || {});
  const fullKey = keys.find((k) => isFullNameHeader(k)) || findColumnKey(keys, FULL_NAME_HEADERS);
  let lastKey = findColumnKey(keys, LAST_NAME_HEADERS);
  let firstKey = findColumnKey(keys, FIRST_NAME_HEADERS);
  if (lastKey && isFullNameHeader(lastKey)) lastKey = null;
  if (firstKey && lastKey && firstKey === lastKey) firstKey = null;
  if (fullKey && (fullKey === lastKey || fullKey === firstKey) && !(lastKey && firstKey && lastKey !== firstKey)) {
    lastKey = null;
    firstKey = null;
  }
  const noKey = findColumnKey(keys, NO_HEADERS);
  const nameKey = lastKey || firstKey ? null : fullKey || findColumnKey(keys, ["нэр", "name"]);

  const out = [];
  const seen = new Set();
  rows.forEach((row) => {
    let lastName = "";
    let firstName = "";
    if (lastKey && firstKey && lastKey !== firstKey) {
      lastName = String(row[lastKey] ?? "").trim();
      firstName = String(row[firstKey] ?? "").trim();
    } else if (lastKey && !firstKey) {
      const split = splitFullStudentName(row[lastKey]);
      lastName = split.lastName;
      firstName = split.firstName;
    } else if (firstKey && !lastKey) {
      const split = splitFullStudentName(row[firstKey]);
      lastName = split.lastName;
      firstName = split.firstName;
    } else if (nameKey) {
      const split = splitFullStudentName(row[nameKey]);
      lastName = split.lastName;
      firstName = split.firstName;
    } else {
      return;
    }
    if (lastName && !firstName) {
      const split = splitFullStudentName(lastName);
      lastName = split.lastName;
      firstName = split.firstName;
    } else if (firstName && !lastName) {
      const split = splitFullStudentName(firstName);
      lastName = split.lastName;
      firstName = split.firstName;
    }
    if (!lastName || !firstName) return;
    if (LAST_NAME_HEADERS.includes(normalizeHeader(lastName)) || FIRST_NAME_HEADERS.includes(normalizeHeader(firstName))) return;
    const key = `${lastName.toLowerCase()}|${firstName.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    let studentNo = null;
    if (noKey != null && row[noKey] !== "" && row[noKey] != null) {
      const n = Number(row[noKey]);
      studentNo = Number.isFinite(n) ? n : null;
    }
    if (studentNo == null) studentNo = out.length + 1;
    out.push({ lastName, firstName, studentNo });
  });
  return out;
}

async function readStudentsFromExcelFile(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
  return parseStudentsFromSheet(rows);
}

function downloadStudentTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    ["№", "Овог", "Нэр"],
    [1, "Бат", "Эрдэнэ"],
    [2, "Дорж", "Сараа"],
    [3, "Ганбат", "Тэмүүлэн"],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Сурагчид");
  XLSX.writeFile(wb, "suragchid-zagvar.xlsx");
}

const QUIZ_LETTER_INDEX = {
  А: 0, Б: 1, В: 2, Г: 3,
  A: 0, B: 1, C: 2, D: 3,
  а: 0, б: 1, в: 2, г: 3,
  a: 0, b: 1, c: 2, d: 3,
};

function quizLetterIndex(ch) {
  if (!ch) return null;
  if (QUIZ_LETTER_INDEX[ch] != null) return QUIZ_LETTER_INDEX[ch];
  const up = ch.toUpperCase();
  return QUIZ_LETTER_INDEX[up] != null ? QUIZ_LETTER_INDEX[up] : null;
}

function matchSubjectName(raw, names) {
  const s = String(raw || "").trim();
  const list = (names || []).filter(Boolean);
  if (!s) return list[0] || "";
  const exact = list.find((x) => x.toLowerCase() === s.toLowerCase());
  if (exact) return exact;
  const fuzzy = list.find(
    (x) => s.toLowerCase().includes(x.toLowerCase()) || x.toLowerCase().includes(s.toLowerCase())
  );
  if (fuzzy) return fuzzy;
  return s;
}

/** Тогтмол форматтай текстээс шалгалтын асуулт гаргана */
function parseQuizFromText(raw, subjectNames = []) {
  const text = String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ");

  let title = "";
  let subject = subjectNames[0] || "";
  const titleMatch = text.match(/^\s*Гарчиг\s*[:：]\s*(.+)$/im);
  if (titleMatch) title = titleMatch[1].trim();
  const subjectMatch = text.match(/^\s*Хичээл\s*[:：]\s*(.+)$/im);
  if (subjectMatch) {
    subject = matchSubjectName(subjectMatch[1], subjectNames);
  }

  const re = /(?:^|\n)\s*(\d+)\s*[\.\)]\s*([\s\S]*?)(?=(?:\n\s*\d+\s*[\.\)]\s*)|$)/g;
  const questions = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    let block = m[2].trim();
    if (!block) continue;

    let correct = 0;
    const correctMatch =
      block.match(/Зөв\s*(?:хариулт)?\s*[:：]\s*([АБВГабвгABCDabcd])/i) ||
      block.match(/Correct\s*[:：]\s*([ABCDabcd])/i);
    if (correctMatch) {
      const idx = quizLetterIndex(correctMatch[1]);
      if (idx != null) correct = idx;
    }

    let points = 1;
    const pointsMatch =
      block.match(/(?:^|\n)\s*Оноо\s*[:：]\s*(\d+)/im) ||
      block.match(/(?:^|\n)\s*Points?\s*[:：]\s*(\d+)/im) ||
      block.match(/\((\d+)\s*оноо\)/i);
    if (pointsMatch) {
      const n = Number(pointsMatch[1]);
      if (Number.isFinite(n) && n > 0) points = Math.min(1000, Math.round(n));
    }

    block = block
      .replace(/\n?\s*Зөв\s*(?:хариулт)?\s*[:：]\s*[АБВГабвгABCDabcd]\s*/gi, "\n")
      .replace(/\n?\s*Correct\s*[:：]\s*[ABCDabcd]\s*/gi, "\n")
      .replace(/\n?\s*Оноо\s*[:：]\s*\d+\s*/gi, "\n")
      .replace(/\n?\s*Points?\s*[:：]\s*\d+\s*/gi, "\n")
      .replace(/\((\d+)\s*оноо\)/gi, "")
      .trim();

    const options = ["", "", "", ""];
    const optRe = /(?:^|\n)\s*([АБВГабвгABCDabcd])\s*[\)\.\-:：]\s*(.+)/g;
    const starts = [];
    let om;
    while ((om = optRe.exec(block)) !== null) {
      const idx = quizLetterIndex(om[1]);
      if (idx == null || idx > 3) continue;
      options[idx] = om[2].replace(/\s+/g, " ").trim();
      starts.push(om.index);
    }

    let qText = block;
    if (starts.length) {
      qText = block.slice(0, starts[0]).replace(/\s+/g, " ").trim();
    } else {
      qText = block.replace(/\s+/g, " ").trim();
    }

    if (!qText) continue;
    questions.push({
      text: qText,
      imageUrl: "",
      options: options.map((t) => ({ text: t, imageUrl: "" })),
      correct,
      points,
    });
  }

  return { title, subject, questions };
}

async function extractTextFromPdfFile(file) {
  const buf = await file.arrayBuffer();
  const pdf = await getDocument({ data: buf }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let lastY = null;
    const lines = [];
    let line = "";
    for (const item of content.items) {
      if (!item.str && !item.hasEOL) continue;
      const y = item.transform?.[5];
      if (lastY != null && y != null && Math.abs(y - lastY) > 4) {
        if (line.trim()) lines.push(line.trim());
        line = "";
      }
      if (item.str) {
        const needSpace = line && !/\s$/.test(line) && !/^\s/.test(item.str);
        line += (needSpace ? " " : "") + item.str;
      }
      if (item.hasEOL) {
        if (line.trim()) lines.push(line.trim());
        line = "";
        lastY = null;
        continue;
      }
      lastY = y ?? lastY;
    }
    if (line.trim()) lines.push(line.trim());
    pages.push(lines.join("\n"));
  }
  return pages.join("\n\n");
}

async function readQuizFromFile(file, subjectNames = []) {
  const name = (file.name || "").toLowerCase();
  let text = "";
  if (name.endsWith(".pdf")) {
    text = await extractTextFromPdfFile(file);
  } else {
    text = await file.text();
  }
  return { text, parsed: parseQuizFromText(text, subjectNames) };
}

function emptyOption() {
  return { text: "", imageUrl: "" };
}

const QUESTION_TYPES = [
  { id: "single", label: "Нэг хариулт сонгох" },
  { id: "multi", label: "Олон хариулт сонгох" },
  { id: "boolean", label: "Үнэн / Худал" },
  { id: "open", label: "Задгай хариулт" },
  { id: "match", label: "Харгалзуулах" },
  { id: "order", label: "Эрэмбэлэх" },
];

function questionType(q) {
  const t = q?.type;
  if (t === "multi" || t === "boolean" || t === "open" || t === "match" || t === "order") return t;
  return "single";
}

function emptyPair() {
  return { left: emptyOption(), right: emptyOption() };
}

function normalizePair(pair) {
  return {
    left: normalizeOption(pair?.left || emptyOption()),
    right: normalizeOption(pair?.right || emptyOption()),
  };
}

function defaultPairs() {
  return [emptyPair(), emptyPair(), emptyPair()];
}

function defaultOrderItems() {
  return [emptyOption(), emptyOption(), emptyOption()];
}

function pairHasContent(pair) {
  const p = normalizePair(pair);
  return optionHasContent(p.left) && optionHasContent(p.right);
}

function booleanOptions() {
  return [
    { text: "Үнэн", imageUrl: "" },
    { text: "Худал", imageUrl: "" },
  ];
}

function emptyQuestion() {
  return {
    type: "single",
    text: "",
    imageUrl: "",
    options: [emptyOption(), emptyOption(), emptyOption(), emptyOption()],
    correct: 0,
    corrects: [],
    answers: [],
    pairs: [],
    items: [],
    points: 1,
  };
}

function applyQuestionType(q, type) {
  const nextType = questionType({ type });
  const base = { ...q, type: nextType };
  if (nextType === "boolean") {
    return {
      ...base,
      options: booleanOptions(),
      correct: q?.correct === 1 ? 1 : 0,
      corrects: [],
      answers: [],
    };
  }
  if (nextType === "open") {
    const answers = Array.isArray(q?.answers) && q.answers.length ? q.answers : [""];
    return { ...base, answers, corrects: [], pairs: [], items: [] };
  }
  if (nextType === "match") {
    const pairs = Array.isArray(q?.pairs) && q.pairs.length >= 2 ? q.pairs.map(normalizePair) : defaultPairs();
    return { ...base, pairs, items: [], corrects: [], answers: [] };
  }
  if (nextType === "order") {
    const items = Array.isArray(q?.items) && q.items.length >= 2 ? q.items.map(normalizeOption) : defaultOrderItems();
    return { ...base, items, pairs: [], corrects: [], answers: [] };
  }
  const options = (q?.options || []).map(normalizeOption);
  while (options.length < 4) options.push(emptyOption());
  return {
    ...base,
    options: options.slice(0, 4),
    corrects: nextType === "multi" ? (Array.isArray(q?.corrects) && q.corrects.length ? q.corrects : [typeof q?.correct === "number" ? q.correct : 0]) : [],
    answers: [],
  };
}

function emptyQuizForm() {
  return {
    title: "",
    subject: "",
    durationMinutes: 30,
    classId: "",
    grade: "",
    forGrade: false,
    questions: [emptyQuestion()],
  };
}

function quizFormIsDirty(form, editingId) {
  if (editingId) return true;
  if (String(form?.title || "").trim()) return true;
  return (form?.questions || []).some((q) => {
    const nq = normalizeQuestion(q);
    return questionHasContent(nq) || nq.options.some(optionHasContent) || filledOpenAnswers(nq).length > 0 || (nq.pairs || []).some(pairHasContent) || (nq.items || []).some(optionHasContent);
  });
}

function parseGradeFromClassName(name) {
  const m = String(name || "").match(/^(\d{1,2})/);
  if (!m) return null;
  const g = Number(m[1]);
  return GRADES.includes(g) ? g : null;
}

function studentGradeFromSession(session) {
  if (!session) return null;
  const g = Number(session.grade);
  if (Number.isFinite(g) && GRADES.includes(g)) return g;
  return parseGradeFromClassName(session.className);
}

function sortClasses(list) {
  return [...(list || [])].sort((a, b) => {
    const g = (Number(a.grade) || 0) - (Number(b.grade) || 0);
    if (g !== 0) return g;
    return String(a.section || "").localeCompare(String(b.section || ""), "mn");
  });
}

function quizAudienceLabel(quiz, classes = []) {
  if (quiz?.forGrade && quiz.grade != null && quiz.grade !== "") {
    return `${quiz.grade}-р анги (бүх бүлэг)`;
  }
  const cls = (classes || []).find((c) => c.id === quiz?.classId);
  if (cls) return `${cls.name} анги`;
  if (quiz?.classId) return "Сонгосон анги";
  if (quiz?.grade != null && quiz.grade !== "") return `${quiz.grade}-р анги`;
  return "Бүх анги";
}

function quizVisibleToStudent(quiz, session) {
  if (!quiz) return false;
  if (quiz.isPaper) return false;
  const hasClass = Boolean(quiz.classId);
  const hasGrade = quiz.grade != null && quiz.grade !== "" && Number(quiz.grade) > 0;
  if (!hasClass && !hasGrade) return true;
  if (!session) return false;
  if (quiz.forGrade && hasGrade) {
    const g = studentGradeFromSession(session);
    return g != null && Number(quiz.grade) === Number(g);
  }
  if (hasClass) return quiz.classId === session.classId;
  if (hasGrade) {
    const g = studentGradeFromSession(session);
    return g != null && Number(quiz.grade) === Number(g);
  }
  return false;
}

function normalizeOption(o) {
  if (typeof o === "string") return { text: o, imageUrl: "" };
  const opt = { text: o?.text || "", imageUrl: o?.imageUrl || "" };
  if (typeof o?.originalOptionIndex === "number") opt.originalOptionIndex = o.originalOptionIndex;
  return opt;
}

function parseScoreNumber(value) {
  if (typeof value === "number") return value;
  const raw = String(value ?? "").trim().replace(",", ".");
  if (!raw) return NaN;
  return Number(raw);
}

function roundScoreValue(value, digits = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** digits;
  return Math.round((n + Number.EPSILON) * factor) / factor;
}

function paperPoints(value) {
  const n = parseScoreNumber(value);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(1000, roundScoreValue(n));
}

function questionPoints(q) {
  if (q?.paper) return paperPoints(q?.points);
  const n = Number(q?.points);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(1000, Math.round(n));
}

function questionPointsValid(q) {
  if (q?.points === "" || q?.points === null) return false;
  const n = Number(q?.points ?? 1);
  return Number.isFinite(n) && n >= 1 && n <= 1000;
}

function quizTotalPoints(questions) {
  return (questions || []).reduce((sum, q) => sum + questionPoints(q), 0);
}

function optionPreview(opt) {
  const o = normalizeOption(opt);
  if (plainTextFromHtml(o.text) || hasDollarFormula(o.text)) return o.text;
  if (o.imageUrl) return "Зураг";
  return "";
}

function questionFingerprint(q) {
  const nq = normalizeQuestion(q);
  return `${nq.text || ""}\n${nq.imageUrl || ""}`;
}

function optionFingerprint(opt) {
  const o = normalizeOption(opt);
  return `${o.text || ""}\n${o.imageUrl || ""}`;
}

function teacherOptionIndex(nq, shuffledIndex) {
  const opt = nq?.options?.[shuffledIndex];
  if (typeof opt?.originalOptionIndex === "number") return opt.originalOptionIndex;
  return shuffledIndex;
}

function attachOriginalOrder(shuffledQuestions, originalQuestions) {
  const orig = (originalQuestions || []).map((q) => normalizeQuestion(q));
  const used = new Set();
  return (shuffledQuestions || []).map((q, i) => {
    const nq = normalizeQuestion(q);
    let originalIndex = typeof nq.originalIndex === "number" ? nq.originalIndex : null;
    if (originalIndex == null || originalIndex < 0 || originalIndex >= orig.length) {
      const fp = questionFingerprint(nq);
      const idx = orig.findIndex((oq, oi) => !used.has(oi) && questionFingerprint(oq) === fp);
      originalIndex = idx >= 0 ? idx : i;
    }
    if (originalIndex >= 0 && originalIndex < orig.length) used.add(originalIndex);
    const source = orig[originalIndex] || orig[i];
    const options = nq.options.map((opt) => {
      if (typeof opt.originalOptionIndex === "number") return opt;
      const oi = source ? source.options.findIndex((oo) => optionFingerprint(oo) === optionFingerprint(opt)) : -1;
      return oi >= 0 ? { ...opt, originalOptionIndex: oi } : opt;
    });
    return {
      ...nq,
      options,
      originalIndex,
      originalCorrect: typeof nq.originalCorrect === "number"
        ? nq.originalCorrect
        : (source ? source.correct : nq.correct),
      originalCorrects: Array.isArray(nq.originalCorrects)
        ? nq.originalCorrects
        : (source ? source.corrects : nq.corrects),
    };
  });
}

function optionLabelsForIndexes(nq, indexes) {
  return (indexes || [])
    .map((idx) => {
      const orig = teacherOptionIndex(nq, idx);
      return LETTERS[orig] || "";
    })
    .filter(Boolean)
    .join(", ");
}

function optionTextsForIndexes(nq, indexes) {
  return (indexes || [])
    .map((idx) => optionPreview(nq.options[idx]))
    .filter(Boolean)
    .join(" · ");
}

function buildAttemptDetails(questions, quizAnswers) {
  const details = (questions || []).map((q, i) => {
    const nq = normalizeQuestion(q);
    const pts = questionPoints(nq);
    const chosen = quizAnswers?.[i];
    const unanswered = !isQuestionAnswered(nq, chosen);
    const isCorrect = !unanswered && isQuestionCorrect(nq, chosen);
    const originalIndex = typeof nq.originalIndex === "number" ? nq.originalIndex : i;
    let chosenLabel = "";
    let chosenText = "";
    let chosenImageUrl = "";
    let correctLabel = "";
    let correctText = "";
    let correctImageUrl = "";
    if (nq.type === "open") {
      chosenText = unanswered ? "" : String(chosen || "");
      correctText = filledOpenAnswers(nq).join(" / ");
    } else if (nq.type === "multi") {
      const chosenIdx = unanswered ? [] : chosen;
      const correctIdx = nq.corrects;
      chosenLabel = unanswered ? "" : optionLabelsForIndexes(nq, chosenIdx);
      chosenText = unanswered ? "" : optionTextsForIndexes(nq, chosenIdx);
      correctLabel = Array.isArray(nq.originalCorrects) && nq.originalCorrects.length
        ? nq.originalCorrects.map((idx) => LETTERS[idx] || "").filter(Boolean).join(", ")
        : optionLabelsForIndexes(nq, correctIdx);
      correctText = optionTextsForIndexes(nq, correctIdx);
    } else if (nq.type === "match") {
      const rights = matchRightsOf(nq);
      chosenText = unanswered
        ? ""
        : nq.pairs.map((pair, i) => `${plainTextFromHtml(pair.left.text) || i + 1} → ${optionPreview(rights[chosen[i]]) || "—"}`).join("; ");
      correctText = nq.pairs.map((pair, i) => `${plainTextFromHtml(pair.left.text) || i + 1} → ${optionPreview(pair.right) || "—"}`).join("; ");
    } else if (nq.type === "order") {
      const correctItems = [...nq.items].sort((a, b) => (a.originalOptionIndex ?? 0) - (b.originalOptionIndex ?? 0));
      chosenText = unanswered ? "" : orderItemsByAnswer(nq, chosen).map((item) => optionPreview(item)).join(" → ");
      correctText = correctItems.map((item) => optionPreview(item)).join(" → ");
    } else {
      const chosenOpt = !unanswered ? nq.options[chosen] : null;
      const correctOpt = nq.options[nq.correct];
      const chosenOrig = unanswered ? null : teacherOptionIndex(nq, chosen);
      const correctOrig = typeof nq.originalCorrect === "number" ? nq.originalCorrect : teacherOptionIndex(nq, nq.correct);
      chosenLabel = chosenOrig != null && LETTERS[chosenOrig] ? LETTERS[chosenOrig] : "";
      chosenText = chosenOpt ? optionPreview(chosenOpt) : "";
      chosenImageUrl = chosenOpt?.imageUrl || "";
      correctLabel = LETTERS[correctOrig] || "";
      correctText = correctOpt ? optionPreview(correctOpt) : "";
      correctImageUrl = correctOpt?.imageUrl || "";
    }
    return {
      text: nq.text,
      imageUrl: nq.imageUrl,
      points: pts,
      earned: isCorrect ? pts : 0,
      isCorrect,
      unanswered,
      originalIndex,
      chosenLabel,
      chosenText,
      chosenImageUrl,
      correctLabel,
      correctText,
      correctImageUrl,
    };
  });
  return details.sort((a, b) => a.originalIndex - b.originalIndex);
}

function letterFromQuizOption(question, text, imageUrl) {
  if (!question) return "";
  const nq = normalizeQuestion(question);
  const idx = nq.options.findIndex((o) => {
    const preview = optionPreview(o);
    if (text && preview === text) return true;
    if (imageUrl && o.imageUrl && o.imageUrl === imageUrl) return true;
    return false;
  });
  return idx >= 0 ? LETTERS[idx] : "";
}

function orderDetailsForTeacher(details, quiz) {
  const list = normalizeAttemptDetails(details);
  if (!list.length) return list;
  const questions = quiz?.questions || [];
  const used = new Set();
  const mapped = list.map((d, i) => {
    let originalIndex = typeof d.originalIndex === "number" ? d.originalIndex : null;
    if ((originalIndex == null || originalIndex < 0) && questions.length) {
      const idx = questions.findIndex((q, qi) => {
        if (used.has(qi)) return false;
        const nq = normalizeQuestion(q);
        return (nq.text || "") === (d.text || "") && (nq.imageUrl || "") === (d.imageUrl || "");
      });
      if (idx >= 0) originalIndex = idx;
    }
    if (originalIndex != null && originalIndex >= 0) used.add(originalIndex);
    const source = originalIndex != null ? questions[originalIndex] : null;
    return {
      ...d,
      originalIndex: originalIndex == null ? 1000 + i : originalIndex,
      chosenLabel: d.unanswered ? "" : (letterFromQuizOption(source, d.chosenText, d.chosenImageUrl) || d.chosenLabel),
      correctLabel: letterFromQuizOption(source, d.correctText, d.correctImageUrl) || d.correctLabel,
    };
  });
  return mapped.sort((a, b) => a.originalIndex - b.originalIndex);
}

const PERFORMANCE_LEVELS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

function performanceLevel(pct) {
  if (pct >= 90) return "VIII";
  if (pct >= 80) return "VII";
  if (pct >= 70) return "VI";
  if (pct >= 60) return "V";
  if (pct >= 50) return "IV";
  if (pct >= 40) return "III";
  if (pct >= 20) return "II";
  return "I";
}

function detailQuestionIndex(d, fallback) {
  if (typeof d?.originalIndex === "number" && d.originalIndex >= 0 && d.originalIndex < 1000) return d.originalIndex;
  return fallback;
}

function quizQuestionColumns(quiz, attempts) {
  if (quiz?.questions?.length) {
    return quiz.questions.map((q, i) => {
      const nq = normalizeQuestion(q);
      return { index: i, points: questionPoints(nq), text: nq.text || "" };
    });
  }
  let max = 0;
  const pointsByIndex = {};
  (attempts || []).forEach((a) => {
    const details = orderDetailsForTeacher(a.details, quiz);
    details.forEach((d, i) => {
      const idx = detailQuestionIndex(d, i);
      max = Math.max(max, idx + 1);
      if (pointsByIndex[idx] == null) pointsByIndex[idx] = d.points;
    });
  });
  return Array.from({ length: max }, (_, i) => ({
    index: i,
    points: pointsByIndex[i] || 1,
    text: "",
  }));
}

function earnedByQuestion(attempt, columns, quiz) {
  const details = orderDetailsForTeacher(attempt?.details, quiz);
  if (!details.length) return columns.map(() => null);
  const map = {};
  details.forEach((d, i) => {
    map[detailQuestionIndex(d, i)] = d.earned;
  });
  return columns.map((c) => (c.index in map ? map[c.index] : 0));
}

function quizBelongsToClass(quiz, cls) {
  if (!quiz || !cls) return false;
  if (quiz.classId && quiz.classId === cls.id) return true;
  if (quiz.forGrade && quiz.grade != null && Number(quiz.grade) === Number(cls.grade)) return true;
  return false;
}

function isPaperQuiz(quiz) {
  return Boolean(quiz?.isPaper);
}

function paperExamQuestions(taskPoints) {
  return (taskPoints || []).map((points, i) => ({
    type: "open",
    text: `Даалгавар ${i + 1}`,
    imageUrl: "",
    options: [],
    correct: 0,
    corrects: [],
    answers: [],
    pairs: [],
    items: [],
    points: paperPoints(points),
    paper: true,
  }));
}

function paperExamSqlMissing(error) {
  const msg = String(error?.message || "");
  return error?.code === "PGRST204" || /is_paper|schema cache/i.test(msg);
}

function paperDecimalSqlMissing(error) {
  const msg = String(error?.message || "");
  return /invalid input syntax for (type )?integer|column .*score.*integer|column .*total.*integer/i.test(msg);
}

function clampPaperScore(value, max) {
  if (value === "" || value == null) return null;
  const n = parseScoreNumber(value);
  if (!Number.isFinite(n)) return null;
  const cap = parseScoreNumber(max);
  const limit = Number.isFinite(cap) && cap > 0 ? roundScoreValue(cap) : 0;
  return Math.max(0, Math.min(limit, roundScoreValue(n)));
}

function studentNamesInClass(students, classId) {
  return new Set((students || []).filter((s) => s.classId === classId).map((s) => s.name));
}

function attemptsForClass(attempts, students, classId) {
  const names = studentNamesInClass(students, classId);
  return (attempts || []).filter((a) => names.has(a.studentName));
}

function makeQuizAnalysisGroup(quiz, attempts, students) {
  const related = (attempts || []).filter(
    (a) =>
      (quiz?.id && !String(quiz.id).startsWith("title:") && a.quizId === quiz.id) ||
      a.quizTitle === quiz?.title
  );
  const grouped = groupAttemptsByQuiz(related, quiz ? [quiz] : [], students);
  if (grouped[0]) return grouped[0];
  return {
    key: quiz?.id || `title:${quiz?.title || "unknown"}`,
    quizId: quiz?.id,
    quizTitle: quiz?.title || "Шалгалт",
    subject: quiz?.subject || "",
    quiz: quiz || null,
    attempts: [],
    rows: [],
    columns: quizQuestionColumns(quiz, []),
  };
}

function groupAttemptsByQuiz(attempts, quizzes, students) {
  const map = new Map();
  (attempts || []).forEach((a) => {
    const key = a.quizId || `title:${a.quizTitle}`;
    if (!map.has(key)) {
      const quiz = quizzes.find((q) => q.id === a.quizId) || null;
      map.set(key, {
        key,
        quizId: a.quizId,
        quizTitle: a.quizTitle,
        subject: a.subject,
        quiz,
        attempts: [],
      });
    }
    map.get(key).attempts.push(a);
  });
  return [...map.values()].map((g) => {
    const latest = new Map();
    [...g.attempts].sort((a, b) => b.date - a.date).forEach((a) => {
      if (!latest.has(a.studentName)) latest.set(a.studentName, a);
    });
    const rows = [...latest.values()].sort((a, b) => {
      const sa = (students || []).find((s) => s.name === a.studentName);
      const sb = (students || []).find((s) => s.name === b.studentName);
      if (sa?.studentNo != null && sb?.studentNo != null) return sa.studentNo - sb.studentNo;
      return String(a.studentName).localeCompare(String(b.studentName), "mn");
    });
    const columns = quizQuestionColumns(g.quiz, g.attempts);
    return { ...g, rows, columns };
  });
}

const VARIANT_TOKEN = "(?:[АБВГДЕABCDабвгдеabcd]|[1-9]|I{1,3}|IV|VI{0,3}|IX|X)";

function normalizeVariantToken(token) {
  const raw = String(token || "").trim();
  if (!raw) return "";
  const up = raw.toUpperCase();
  const cyr = { A: "А", B: "Б", C: "В", D: "Г", E: "Д" };
  return cyr[up] || up;
}

function parseQuizVariantTitle(title) {
  const raw = String(title || "").trim();
  if (!raw) return { baseTitle: "", variant: "" };
  const patterns = [
    new RegExp(`^(.*?)[\\s\\-–—:]*[\\(\\[]?\\s*(${VARIANT_TOKEN})\\s*хувилбар\\s*[\\)\\]]?$`, "i"),
    new RegExp(`^(.*?)[\\s\\-–—:]*хувилбар\\s*[\\(\\[]?\\s*(${VARIANT_TOKEN})\\s*[\\)\\]]?$`, "i"),
    new RegExp(`^(.*?)\\s+([1-9])\\s*-?\\s*р\\s*хувилбар$`, "i"),
    new RegExp(`^(.*?)\\s*[\\(\\[]\\s*(${VARIANT_TOKEN})\\s*[\\)\\]]$`, "i"),
    /^(.*\S)\s+[\-–—]?\s*([АБВГДЕABCDабвгдеabcd])$/i,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (!m) continue;
    const baseTitle = String(m[1] || "").replace(/[\s\-–—:]+$/g, "").trim();
    const variant = normalizeVariantToken(m[2]);
    if (baseTitle && variant) return { baseTitle, variant };
  }
  return { baseTitle: raw, variant: "" };
}

function quizVariantGroupKey(quiz) {
  const parsed = parseQuizVariantTitle(quiz?.title);
  if (!parsed.variant) return "";
  const grade = quiz?.grade != null && quiz.grade !== "" ? String(quiz.grade) : "";
  return `${String(quiz?.subject || "").trim().toLowerCase()}::${grade}::${parsed.baseTitle.toLowerCase()}`;
}

function combinedQuestionColumns(quizzes, attempts) {
  const quizList = (quizzes || []).filter((quiz) => quiz?.questions?.length);
  if (quizList.length) {
    const maxLen = Math.max(...quizList.map((quiz) => quiz.questions.length));
    return Array.from({ length: maxLen }, (_, i) => {
      const pointsList = quizList
        .map((quiz) => (quiz.questions[i] ? questionPoints(normalizeQuestion(quiz.questions[i])) : null))
        .filter((points) => points != null);
      return {
        index: i,
        points: pointsList[0] || 1,
        text: `Даалгавар ${i + 1}`,
      };
    });
  }
  return quizQuestionColumns(null, attempts);
}

function quizForAttempt(quizzes, attempt) {
  return (quizzes || []).find((q) => q?.id && q.id === attempt?.quizId)
    || (quizzes || []).find((q) => q?.title && q.title === attempt?.quizTitle)
    || null;
}

function variantLabelForAttempt(attempt, quizzes) {
  const quiz = quizForAttempt(quizzes, attempt);
  const parsed = parseQuizVariantTitle(quiz?.title || attempt?.quizTitle);
  return parsed.variant || quiz?.title || attempt?.quizTitle || "";
}

function sortAnalysisRows(rows, students) {
  return [...(rows || [])].sort((a, b) => {
    const sa = (students || []).find((s) => s.name === a.studentName);
    const sb = (students || []).find((s) => s.name === b.studentName);
    if (sa?.studentNo != null && sb?.studentNo != null) return sa.studentNo - sb.studentNo;
    return String(a.studentName).localeCompare(String(b.studentName), "mn");
  });
}

function makeCombinedQuizAnalysisGroup(quizzes, attempts, students) {
  const quizList = (quizzes || []).filter(Boolean);
  const ids = new Set(quizList.map((q) => q.id).filter((id) => id && !String(id).startsWith("title:")));
  const titles = new Set(quizList.map((q) => q.title).filter(Boolean));
  const related = (attempts || []).filter(
    (a) => (a.quizId && ids.has(a.quizId)) || titles.has(a.quizTitle)
  );
  const latest = new Map();
  [...related].sort((a, b) => b.date - a.date).forEach((a) => {
    if (!latest.has(a.studentName)) latest.set(a.studentName, a);
  });
  const rows = sortAnalysisRows(
    [...latest.values()].map((a) => {
      const sourceQuiz = quizForAttempt(quizList, a);
      return {
        ...a,
        sourceQuiz,
        variantLabel: variantLabelForAttempt(a, quizList),
      };
    }),
    students
  );
  const canonical = quizList.find((q) => q.questions?.length) || quizList[0] || null;
  const parsed = parseQuizVariantTitle(quizList[0]?.title);
  const sameBase = quizList.every((q) => parseQuizVariantTitle(q.title).baseTitle.toLowerCase() === parsed.baseTitle.toLowerCase());
  const quizTitle = sameBase && parsed.baseTitle
    ? parsed.baseTitle
    : quizList.map((q) => q.title).filter(Boolean).join(" + ") || "Нэгтгэсэн шалгалт";
  const variantLabels = [...new Set(quizList.map((q) => parseQuizVariantTitle(q.title).variant || q.title).filter(Boolean))];
  return {
    key: `combined:${quizList.map((q) => q.id).sort().join(",")}`,
    combined: true,
    quizId: null,
    quizTitle,
    variantLabels,
    subject: quizList.find((q) => q.subject)?.subject || "",
    quiz: canonical,
    quizzes: quizList,
    attempts: related,
    rows,
    columns: combinedQuestionColumns(quizList, related),
  };
}

function earnedByQuestionForGroup(attempt, columns, group) {
  const quiz = attempt?.sourceQuiz || quizForAttempt(group?.quizzes, attempt) || group?.quiz;
  return earnedByQuestion(attempt, columns, quiz);
}

function groupClassQuizzesForResults(classQuizzes) {
  const buckets = new Map();
  (classQuizzes || []).forEach((item) => {
    const key = quizVariantGroupKey(item.quiz);
    if (!key) return;
    if (!buckets.has(key)) {
      const parsed = parseQuizVariantTitle(item.quiz.title);
      buckets.set(key, {
        key: `combined:${key}`,
        baseTitle: parsed.baseTitle,
        subject: item.quiz.subject || "",
        items: [],
      });
    }
    buckets.get(key).items.push(item);
  });
  return [...buckets.values()]
    .filter((bucket) => bucket.items.length >= 2)
    .map((bucket) => {
      const quizzes = bucket.items.map((item) => item.quiz);
      const uniqueStudents = new Set(bucket.items.flatMap((item) => item.studentNames || [])).size;
      const latest = bucket.items.reduce((m, item) => (item.latest > (m || 0) ? item.latest : m), 0);
      const attemptCount = bucket.items.reduce((sum, item) => sum + (item.attemptCount || 0), 0);
      return {
        ...bucket,
        quizzes,
        uniqueStudents,
        latest,
        attemptCount,
        variantLabels: bucket.items.map((item) => parseQuizVariantTitle(item.quiz.title).variant).filter(Boolean),
      };
    })
    .sort((a, b) => (b.latest || 0) - (a.latest || 0) || String(a.baseTitle).localeCompare(String(b.baseTitle), "mn"));
}

function exportQuizGradebook(group) {
  const cols = group.columns;
  const combined = Boolean(group.combined);
  const extra = combined ? 1 : 0;
  const header1 = ["№", "Сурагчийн нэр", ...(combined ? ["Хувилбар"] : []), "Оролдлого", ...cols.map((c) => c.index + 1), "авах", "авсан", "Гүйцэтгэл", "Түвшин"];
  const header2 = ["", "Даалгаврын оноо", ...(combined ? [""] : []), "", ...cols.map((c) => c.points), "", "", "", ""];
  const body = group.rows.map((a, i) => {
    const earned = earnedByQuestionForGroup(a, cols, group);
    const hasCells = earned.some((v) => v != null);
    const max = cols.reduce((s, c) => s + c.points, 0) || a.total || 0;
    const got = hasCells ? roundScoreValue(earned.reduce((s, v) => s + (Number(v) || 0), 0)) : a.score;
    const pct = max > 0 ? (got / max) * 100 : 0;
    const tries = attemptCountForRow(group.attempts, a, null);
    return [i + 1, a.studentName, ...(combined ? [a.variantLabel || ""] : []), tries, ...earned.map((v) => (v == null ? "" : v)), max, got, Number(pct.toFixed(1)), performanceLevel(pct)];
  });
  const n = group.rows.length;
  const colPossible = cols.map((c) => c.points * n);
  const colEarned = cols.map((c, ci) =>
    group.rows.reduce((s, a) => {
      const earned = earnedByQuestionForGroup(a, cols, group);
      return s + (Number(earned[ci]) || 0);
    }, 0)
  );
  const maxIdx = 3 + extra + cols.length;
  const gotIdx = 4 + extra + cols.length;
  const totalPossibleAll = body.reduce((s, r) => s + (Number(r[maxIdx]) || 0), 0);
  const totalEarnedAll = body.reduce((s, r) => s + (Number(r[gotIdx]) || 0), 0);
  const overallPct = totalPossibleAll > 0 ? Number(((totalEarnedAll / totalPossibleAll) * 100).toFixed(1)) : 0;
  const footer1 = ["", "Авах оноо", ...(combined ? [""] : []), "", ...colPossible, totalPossibleAll, "", "", ""];
  const footer2 = ["", "Авсан оноо", ...(combined ? [""] : []), "", ...colEarned, "", totalEarnedAll, "", ""];
  const footer3 = [
    "",
    "Гүйцэтгэл",
    ...(combined ? [""] : []),
    "",
    ...colPossible.map((p, i) => (p > 0 ? Number(((colEarned[i] / p) * 100).toFixed(1)) : 0)),
    "",
    "",
    overallPct,
    "",
  ];
  const ws = XLSX.utils.aoa_to_sheet([header1, header2, ...body, footer1, footer2, footer3]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Үр дүн");
  const name = `${slugifyMn(group.quizTitle || "shalgaltt")}-ur-dun.xlsx`;
  XLSX.writeFile(wb, name);
}

function normalizeAttemptDetails(details) {
  if (!Array.isArray(details)) return [];
  return details.map((d) => ({
    text: d?.text || "",
    imageUrl: d?.imageUrl || "",
    points: paperPoints(d?.points),
    earned: Number.isFinite(parseScoreNumber(d?.earned)) ? Math.max(0, roundScoreValue(parseScoreNumber(d.earned))) : 0,
    isCorrect: Boolean(d?.isCorrect),
    unanswered: Boolean(d?.unanswered),
    originalIndex: typeof d?.originalIndex === "number" ? d.originalIndex : null,
    chosenLabel: d?.chosenLabel || "",
    chosenText: d?.chosenText || "",
    chosenImageUrl: d?.chosenImageUrl || "",
    correctLabel: d?.correctLabel || "",
    correctText: d?.correctText || "",
    correctImageUrl: d?.correctImageUrl || "",
  }));
}

function normalizeOpenAnswers(q) {
  const list = Array.isArray(q?.answers) ? q.answers : (q?.answer ? [q.answer] : []);
  return list.map((a) => String(a || ""));
}

function filledOpenAnswers(q) {
  return normalizeOpenAnswers(q).map((a) => a.trim()).filter(Boolean);
}

function normalizeOpenText(value) {
  return plainTextFromHtml(value).replace(/\s+/g, " ").trim().toLowerCase();
}

function sameIndexSet(a, b) {
  const left = [...new Set((a || []).map(Number).filter((n) => Number.isInteger(n)))].sort((x, y) => x - y);
  const right = [...new Set((b || []).map(Number).filter((n) => Number.isInteger(n)))].sort((x, y) => x - y);
  return left.length === right.length && left.every((v, i) => v === right[i]);
}

function matchRightsOf(nq) {
  if (Array.isArray(nq?.matchRights) && nq.matchRights.length) return nq.matchRights;
  return (nq?.pairs || []).map((pair, i) => ({ ...normalizeOption(pair.right), pairIndex: i }));
}

function orderItemsByAnswer(nq, answer) {
  const items = nq?.items || [];
  const byOrig = {};
  items.forEach((item, i) => {
    const orig = typeof item.originalOptionIndex === "number" ? item.originalOptionIndex : i;
    byOrig[orig] = item;
  });
  const order = Array.isArray(answer) ? answer : items.map((item, i) => (typeof item.originalOptionIndex === "number" ? item.originalOptionIndex : i));
  return order.map((orig) => byOrig[orig]).filter(Boolean);
}

function isQuestionAnswered(q, answer) {
  const type = questionType(q);
  if (type === "open") return Boolean(String(answer || "").trim());
  if (type === "multi") return Array.isArray(answer) && answer.length > 0;
  if (type === "match") {
    const n = (q?.pairs || []).length;
    return Array.isArray(answer) && answer.length === n && answer.every((v) => typeof v === "number");
  }
  if (type === "order") {
    const n = (q?.items || []).length;
    return Array.isArray(answer) && answer.length === n;
  }
  return typeof answer === "number";
}

function isQuestionCorrect(q, answer) {
  const nq = normalizeQuestion(q);
  if (!isQuestionAnswered(nq, answer)) return false;
  if (nq.type === "open") {
    const got = normalizeOpenText(answer);
    return filledOpenAnswers(nq).some((item) => normalizeOpenText(item) === got);
  }
  if (nq.type === "multi") return sameIndexSet(answer, nq.corrects);
  if (nq.type === "match") {
    const rights = matchRightsOf(nq);
    return nq.pairs.every((_, i) => rights[answer[i]]?.pairIndex === i);
  }
  if (nq.type === "order") return answer.every((orig, i) => orig === i);
  return answer === nq.correct;
}

function questionAnswersValid(q) {
  const nq = normalizeQuestion(q);
  if (nq.type === "open") return filledOpenAnswers(nq).length > 0;
  if (nq.type === "boolean") return nq.correct === 0 || nq.correct === 1;
  if (nq.type === "multi") return nq.corrects.length > 0 && nq.options.every(optionHasContent);
  if (nq.type === "match") return nq.pairs.length >= 2 && nq.pairs.every(pairHasContent);
  if (nq.type === "order") return nq.items.length >= 2 && nq.items.every(optionHasContent);
  return nq.options.every(optionHasContent);
}

function normalizeQuestion(q) {
  const type = questionType(q);
  let options;
  if (type === "boolean") {
    const existing = (q?.options || []).map(normalizeOption);
    const texts = existing.map((o) => plainTextFromHtml(o.text).trim());
    options = texts.includes("Үнэн") && texts.includes("Худал") ? existing.slice(0, 2) : booleanOptions();
  } else if (type === "open" || type === "match" || type === "order") {
    options = [];
  } else {
    options = (q?.options || []).map(normalizeOption);
    while (options.length < 4) options.push(emptyOption());
    options = options.slice(0, 4);
  }
  let pairs = [];
  if (type === "match") {
    pairs = (Array.isArray(q?.pairs) ? q.pairs : []).map(normalizePair);
    while (pairs.length < 3) pairs.push(emptyPair());
  }
  let items = [];
  if (type === "order") {
    items = (Array.isArray(q?.items) ? q.items : []).map(normalizeOption);
    while (items.length < 3) items.push(emptyOption());
  }
  const optionCount = options.length || 4;
  const corrects = type === "multi"
    ? [...new Set((Array.isArray(q?.corrects) ? q.corrects : (typeof q?.correct === "number" ? [q.correct] : [])).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < optionCount))].sort((a, b) => a - b)
    : [];
  const nq = {
    type,
    text: q?.text || "",
    imageUrl: q?.imageUrl || "",
    options,
    correct: type === "boolean" ? (q?.correct === 1 ? 1 : 0) : (typeof q?.correct === "number" ? q.correct : 0),
    corrects,
    answers: type === "open" ? normalizeOpenAnswers(q) : [],
    pairs,
    items,
    points: q?.paper ? paperPoints(q?.points) : questionPoints(q),
  };
  if (typeof q?.originalIndex === "number") nq.originalIndex = q.originalIndex;
  if (typeof q?.originalCorrect === "number") nq.originalCorrect = q.originalCorrect;
  if (Array.isArray(q?.originalCorrects)) nq.originalCorrects = q.originalCorrects;
  if (q?.paper) nq.paper = true;
  if (Array.isArray(q?.matchRights)) {
    nq.matchRights = q.matchRights.map((right, i) => ({
      ...normalizeOption(right),
      pairIndex: typeof right?.pairIndex === "number" ? right.pairIndex : i,
    }));
  }
  return nq;
}

function mapQuiz(q) {
  return {
    id: q.id,
    title: q.title,
    subject: q.subject,
    questions: (q.questions || []).map(normalizeQuestion),
    durationMinutes: Number(q.duration_minutes) > 0 ? Number(q.duration_minutes) : 30,
    isOpen: Boolean(q.is_open),
    classId: q.class_id || "",
    grade: q.grade != null && q.grade !== "" ? Number(q.grade) : null,
    forGrade: Boolean(q.for_grade),
    isPaper: Boolean(q.is_paper) || (q.questions || []).some((item) => item?.paper),
    createdAt: new Date(q.created_at).getTime(),
  };
}

function optionHasContent(o) {
  const opt = normalizeOption(o);
  return Boolean(plainTextFromHtml(opt.text) || hasDollarFormula(opt.text) || opt.imageUrl);
}

function plainTextFromHtml(value) {
  const raw = String(value || "");
  if (!raw) return "";
  if (typeof DOMParser === "undefined") return raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const doc = new DOMParser().parseFromString(raw, "text/html");
  return (doc.body.textContent || "").replace(/\u00a0/g, " ").trim();
}

function looksLikeRichHtml(value) {
  return /<\/?(p|div|br|ul|ol|li|b|strong|i|em|u|span|sup|sub|h[1-3])\b/i.test(String(value || ""));
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeTex(value) {
  return String(value || "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 800);
}

function renderKatex(tex, display) {
  try {
    return katex.renderToString(safeTex(tex), {
      throwOnError: false,
      displayMode: Boolean(display),
      strict: "ignore",
      trust: false,
    });
  } catch {
    return escapeHtml(tex);
  }
}

function renderFormulasIn(root) {
  if (!root) return;
  root.querySelectorAll(".cn-formula").forEach((el) => {
    const tex = el.getAttribute("data-tex") || "";
    const display = el.getAttribute("data-display") === "1";
    el.innerHTML = renderKatex(tex, display);
  });
}

function dollarsToFormulaHtml(text) {
  const raw = String(text || "");
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let out = "";
  let last = 0;
  let m;
  while ((m = re.exec(raw))) {
    out += escapeHtml(raw.slice(last, m.index)).replace(/\n/g, "<br>");
    const display = Boolean(m[1]);
    const tex = safeTex(m[1] || m[2] || "");
    if (tex) {
      out += `<span class="cn-formula" data-tex="${escapeHtml(tex)}" data-display="${display ? "1" : "0"}" contenteditable="false">${escapeHtml(tex)}</span>`;
    } else {
      out += escapeHtml(m[0]);
    }
    last = m.index + m[0].length;
  }
  out += escapeHtml(raw.slice(last)).replace(/\n/g, "<br>");
  return out;
}

function hasDollarFormula(value) {
  return /\$\$[\s\S]+?\$\$|\$[^$\n]+\$/.test(String(value || ""));
}

function sanitizeRichHtml(html) {
  if (typeof DOMParser === "undefined") return String(html || "");
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const allowed = new Set(["P", "DIV", "BR", "SPAN", "B", "STRONG", "I", "EM", "U", "SUP", "SUB", "UL", "OL", "LI", "H1", "H2", "H3"]);
  const aligns = new Set(["left", "center", "right", "justify", "start", "end"]);
  function unwrap(child) {
    const parent = child.parentNode;
    while (child.firstChild) parent.insertBefore(child.firstChild, child);
    child.remove();
    clean(parent);
  }
  function clean(node) {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) return;
      if (child.nodeType !== Node.ELEMENT_NODE) {
        child.remove();
        return;
      }
      if (child.tagName === "SPAN" && (child.classList.contains("cn-formula") || child.getAttribute("data-tex"))) {
        const tex = safeTex(child.getAttribute("data-tex") || child.textContent);
        const display = child.getAttribute("data-display") === "1" ? "1" : "0";
        if (!tex) {
          child.remove();
          return;
        }
        while (child.attributes.length) child.removeAttribute(child.attributes[0].name);
        child.className = "cn-formula";
        child.setAttribute("data-tex", tex);
        child.setAttribute("data-display", display);
        child.setAttribute("contenteditable", "false");
        child.textContent = tex;
        return;
      }
      if (!allowed.has(child.tagName) || child.tagName === "SPAN") {
        unwrap(child);
        return;
      }
      const align = (child.style?.textAlign || "").toLowerCase();
      while (child.attributes.length) child.removeAttribute(child.attributes[0].name);
      if (aligns.has(align)) {
        child.style.textAlign = align === "start" ? "left" : align === "end" ? "right" : align;
      }
      clean(child);
    });
  }
  clean(doc.body);
  return doc.body.innerHTML;
}

function normalizeRichText(value) {
  const raw = String(value || "");
  if (!looksLikeRichHtml(raw)) return raw.trim();
  const html = sanitizeRichHtml(raw);
  return plainTextFromHtml(html) ? html : "";
}

function questionHasContent(q) {
  const nq = normalizeQuestion(q);
  return Boolean(plainTextFromHtml(nq.text) || nq.imageUrl);
}

function formatCountdown(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function quizDeadlineKey(quizId, username) {
  return `quiz-deadline:${quizId}:${username || "anon"}`;
}

function quizShuffleKey(quizId, username) {
  return `quiz-shuffle:${quizId}:${username || "anon"}`;
}

function studentIdentityNames(student) {
  const names = [];
  if (student?.name) names.push(student.name);
  if (student?.username) names.push(student.username);
  const full = fullStudentName(student?.lastName, student?.firstName);
  if (full) names.push(full);
  return [...new Set(names.filter(Boolean))];
}

function attemptMatchesStudent(attempt, student) {
  if (!attempt || !student) return false;
  return studentIdentityNames(student).includes(attempt.studentName);
}

function attemptMatchesSession(attempt, session, studentName) {
  if (!attempt) return false;
  const names = new Set(studentIdentityNames(session));
  if (studentName) names.add(studentName);
  return names.has(attempt.studentName);
}

function studentAttemptsForQuiz(attempts, quiz, session, studentName) {
  if (!quiz?.id) return [];
  return (attempts || []).filter((a) => a.quizId === quiz.id && attemptMatchesSession(a, session, studentName));
}

function pendingRetakeGrant(grants, quizId, studentId) {
  if (!quizId || !studentId) return null;
  return (grants || []).find((g) => g.quizId === quizId && g.studentId === studentId && !g.consumedAt) || null;
}

function hasInProgressQuiz(quizId, username) {
  try {
    const deadline = Number(sessionStorage.getItem(quizDeadlineKey(quizId, username)));
    return Boolean(deadline && !Number.isNaN(deadline) && deadline > Date.now());
  } catch {
    return false;
  }
}

function mapRetakeGrant(g) {
  return {
    id: g.id,
    quizId: g.quiz_id,
    studentId: g.student_id,
    grantedAt: g.granted_at ? new Date(g.granted_at).getTime() : 0,
    consumedAt: g.consumed_at ? new Date(g.consumed_at).getTime() : null,
  };
}

function findStudentForAttempt(students, attempt) {
  return (students || []).find((s) => attemptMatchesStudent(attempt, s)) || null;
}

function attemptCountForRow(allAttempts, attempt, student) {
  const names = student ? studentIdentityNames(student) : [attempt?.studentName].filter(Boolean);
  return (allAttempts || []).filter((a) => names.includes(a.studentName)).length;
}

function retakeSqlMissing(error) {
  const msg = error?.message || "";
  return (
    error?.code === "42P01" ||
    error?.code === "PGRST202" ||
    /quiz_retake_grants|consume_quiz_retake_grant|schema cache|does not exist/i.test(msg)
  );
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Сонголтуудыг хольж, зөв хариултын индексийг шинэ байрлалд нь тааруулна */
function shuffleQuestionOptions(question, originalIndex) {
  const q = normalizeQuestion(question);
  const origIdx = typeof q.originalIndex === "number" ? q.originalIndex : originalIndex;
  const originalCorrect = typeof q.originalCorrect === "number" ? q.originalCorrect : q.correct;
  const originalCorrects = Array.isArray(q.originalCorrects) ? q.originalCorrects : q.corrects;
  if (q.type === "match") {
    const rights = q.pairs.map((pair, i) => ({ ...pair.right, pairIndex: i }));
    return {
      ...q,
      originalIndex: origIdx,
      originalCorrect,
      originalCorrects,
      matchRights: shuffleArray(rights),
      points: questionPoints(q),
    };
  }
  if (q.type === "order") {
    const seeded = q.items.map((item, i) => ({
      ...item,
      originalOptionIndex: typeof item.originalOptionIndex === "number" ? item.originalOptionIndex : i,
    }));
    let items = shuffleArray(seeded);
    let tries = 0;
    while (tries < 8 && items.every((item, i) => item.originalOptionIndex === i)) {
      items = shuffleArray(seeded);
      tries += 1;
    }
    return {
      ...q,
      originalIndex: origIdx,
      originalCorrect,
      originalCorrects,
      items,
      points: questionPoints(q),
    };
  }
  if (q.type === "open" || q.options.length < 2) {
    return {
      ...q,
      originalIndex: origIdx,
      originalCorrect,
      originalCorrects,
      points: questionPoints(q),
    };
  }
  const order = shuffleArray(q.options.map((_, i) => i));
  const options = order.map((src) => ({
    ...q.options[src],
    originalOptionIndex: typeof q.options[src].originalOptionIndex === "number" ? q.options[src].originalOptionIndex : src,
  }));
  const correct = order.indexOf(q.correct);
  const corrects = q.type === "multi" ? q.corrects.map((c) => order.indexOf(c)).filter((i) => i >= 0).sort((a, b) => a - b) : [];
  return {
    ...q,
    originalIndex: origIdx,
    originalCorrect,
    originalCorrects,
    options,
    correct: correct >= 0 ? correct : 0,
    corrects,
    points: questionPoints(q),
  };
}

/** Асуулт болон хариултын байрлалыг сурагчид зориулж рандом болгоно */
function shuffleQuizForStudent(quiz) {
  const questions = (quiz.questions || []).map((q, i) => shuffleQuestionOptions(q, i));
  return {
    ...quiz,
    questions: shuffleArray(questions),
  };
}

function loadOrCreateStudentQuiz(quiz, username) {
  const key = quizShuffleKey(quiz.id, username);
  const expectedLen = (quiz.questions || []).length;
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved?.questions) && saved.questions.length === expectedLen) {
        const restored = attachOriginalOrder(saved.questions, quiz.questions);
        return { ...quiz, questions: restored };
      }
    }
  } catch {
    // ignore
  }
  const shuffled = shuffleQuizForStudent(quiz);
  try {
    sessionStorage.setItem(key, JSON.stringify({ questions: shuffled.questions }));
  } catch {
    // ignore
  }
  return shuffled;
}

function fmtDate(ts) {
  const d = new Date(ts);
  return (
    d.toLocaleDateString("mn-MN", { year: "numeric", month: "short", day: "numeric" }) +
    " " +
    d.toLocaleTimeString("mn-MN", { hour: "2-digit", minute: "2-digit" })
  );
}

const LOGIN_REQUEST_KEY = "angiin-login-request";

function studentSessionFromRow(data) {
  return {
    id: data.id,
    classId: data.class_id,
    lastName: data.last_name || "",
    firstName: data.first_name || "",
    name: data.name || fullStudentName(data.last_name, data.first_name),
    username: data.username,
    studentNo: data.student_no,
    className: data.class_name || "",
    grade: data.class_grade != null ? Number(data.class_grade) : parseGradeFromClassName(data.class_name),
  };
}

function mapLoginRequest(r) {
  return {
    id: r.id,
    studentId: r.student_id,
    classId: r.class_id,
    teacherId: r.teacher_id,
    username: r.username,
    studentName: r.student_name,
    className: r.class_name,
    status: r.status,
    createdAt: new Date(r.created_at).getTime(),
  };
}

function loginRequestMissing(error) {
  const msg = error?.message || "";
  return (
    error?.code === "PGRST202" ||
    error?.code === "42P01" ||
    /request_student_login|get_student_login_request|decide_student_login|student_login_requests|schema cache/i.test(msg)
  );
}

function typingTableMissingError(error) {
  const msg = error?.message || "";
  return error?.code === "42P01" || error?.code === "PGRST205" || /typing_drills|schema cache/i.test(msg);
}

function lessonGroupMissingError(error) {
  const msg = error?.message || "";
  return error?.code === "42P01" || error?.code === "PGRST205" || error?.code === "PGRST204" || error?.code === "23502" || /lesson_groups|group_id|parent_id|subject_id/i.test(msg);
}

const TYPING_KEYBOARD_ID = "__keyboard";

function mapTypingDrill(row) {
  return {
    id: row.id,
    title: row.title || "",
    focus: row.focus || "",
    tip: row.tip || "",
    prompt: row.prompt || "",
    goalWpm: Number(row.goal_wpm) || 0,
  };
}

function typingKeyboardVisible(row) {
  return !row || row.prompt !== "hide";
}

const HEADER_TITLE_DEFAULT = "Багшийн самбар";
const HEADER_SUBTITLE_DEFAULT = "Анги, хичээл, шалгалт, үр дүнгээ нэг дороос удирдана.";
const HEADER_SUBJECT_MAX = 8;
const HEADER_SUBJECT_NAME_MAX = 40;

function parseHeaderSubjects(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === HEADER_TITLE_DEFAULT) return [];
  const seen = new Set();
  const names = [];
  for (const part of raw.split(/[,，;；\n]+/)) {
    const name = part.replace(/\s*хичээлийн багш$/i, "").trim().slice(0, HEADER_SUBJECT_NAME_MAX);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
    if (names.length >= HEADER_SUBJECT_MAX) break;
  }
  return names;
}

function formatHeaderSubjects(names) {
  return parseHeaderSubjects((names || []).join(", ")).join(", ");
}

function headerSubjectInputs(value) {
  const names = parseHeaderSubjects(value);
  return names.length ? names : [""];
}

function subjectTeacherHeading(subject) {
  const names = parseHeaderSubjects(subject);
  if (!names.length) return HEADER_TITLE_DEFAULT;
  return `${names.join(", ")} хичээлийн багш`;
}

function uniqueSubjectNames(subjects = []) {
  const seen = new Set();
  const names = [];
  const ranked = [...subjects].sort((a, b) => (Number(a.grade) || 99) - (Number(b.grade) || 99) || String(a.name || "").localeCompare(String(b.name || ""), "mn"));
  for (const subject of ranked) {
    const name = String(subject?.name || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

function quizSubjectNames(headerTitle, subjects = []) {
  const fromProfile = parseHeaderSubjects(headerTitle);
  return fromProfile.length ? fromProfile : uniqueSubjectNames(subjects);
}

function teacherAccountFromUser(user) {
  if (!user?.id || !user.email) return null;
  const meta = user.user_metadata || {};
  const text = (value) => (typeof value === "string" ? value : "");
  return {
    id: user.id,
    email: user.email,
    avatarUrl: text(meta.avatar_url),
    headerName: text(meta.header_name),
    headerTitle: text(meta.header_title),
    headerSubtitle: text(meta.header_subtitle),
  };
}

function loginStatusMessage(status) {
  if (status === "rejected") return "Багш нэвтрэлтийг зөвшөөрсөнгүй.";
  if (status === "cancelled") return "Нэвтрэх хүсэлт цуцлагдлаа.";
  if (status === "expired") return "Хүсэлтийн хугацаа дууслаа. Дахин оролдоно уу.";
  return "Нэвтрэх хүсэлт амжилтгүй боллоо.";
}

export default function ClassroomApp() {
  const [role, setRole] = useState(null); // null | 'teacher' | 'student'
  const [showNamePrompt, setShowNamePrompt] = useState(false);
  const [showTeacherLogin, setShowTeacherLogin] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [studentName, setStudentName] = useState("");
  const [studentSession, setStudentSession] = useState(null); // { id, username, name, classId, className, ... }
  const [studentLoginError, setStudentLoginError] = useState("");
  const [studentLoginLoading, setStudentLoginLoading] = useState(false);
  const [studentLoginRequest, setStudentLoginRequest] = useState(null);
  const [loginRequests, setLoginRequests] = useState([]);
  const [loginDecideBusy, setLoginDecideBusy] = useState(null);
  const [teacherUser, setTeacherUser] = useState(null);
  const [teacherLoginError, setTeacherLoginError] = useState("");
  const [teacherLoginLoading, setTeacherLoginLoading] = useState(false);
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherPassword, setTeacherPassword] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [headerSaving, setHeaderSaving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState("");

  const [lessons, setLessons] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [lessonGroups, setLessonGroups] = useState([]);
  const [lessonGroupsMissing, setLessonGroupsMissing] = useState(false);
  const [students, setStudents] = useState([]);
  const [retakeGrants, setRetakeGrants] = useState([]);
  const [typingOverrides, setTypingOverrides] = useState([]);
  const [typingTableMissing, setTypingTableMissing] = useState(false);
  const [typingSavingId, setTypingSavingId] = useState(null);
  const [typingEditError, setTypingEditError] = useState("");
  const [showTypingKeyboard, setShowTypingKeyboard] = useState(true);
  const [activeClassId, setActiveClassId] = useState(null);
  const [studentLastNameInput, setStudentLastNameInput] = useState("");
  const [studentFirstNameInput, setStudentFirstNameInput] = useState("");
  const [studentImportMsg, setStudentImportMsg] = useState("");
  const [studentImportLoading, setStudentImportLoading] = useState(false);

  const [teacherTab, setTeacherTab] = useState("home");
  const [studentTab, setStudentTab] = useState("home");
  const [battleAttention, setBattleAttention] = useState(false);
  const markBattle = useCallback((active) => setBattleAttention(Boolean(active)), []);

  const [activeLesson, setActiveLesson] = useState(null);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);

  const [lessonForm, setLessonForm] = useState({ title: "", subject: "", subjectId: null, grade: null, groupId: null, content: "", file: null });
  const [lessonSaving, setLessonSaving] = useState(false);
  const [quizForm, setQuizForm] = useState(emptyQuizForm);
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [quizEditorOpen, setQuizEditorOpen] = useState(false);
  const [classForm, setClassForm] = useState({ grade: 7, section: "А" });

  const mapLesson = (l) => ({
    id: l.id,
    title: l.title,
    subject: l.subject,
    subjectId: l.subject_id || null,
    groupId: l.group_id || null,
    grade: l.grade != null && l.grade !== "" ? Number(l.grade) : null,
    content: l.content || "",
    fileUrl: l.file_url || "",
    fileName: l.file_name || "",
    filePath: l.file_path || "",
    createdAt: new Date(l.created_at).getTime(),
  });
  const mapSubject = (s) => ({
    id: s.id,
    teacherId: s.teacher_id,
    name: s.name,
    grade: s.grade != null && s.grade !== "" ? Number(s.grade) : null,
    createdAt: new Date(s.created_at).getTime(),
  });
  const mapLessonGroup = (g) => ({
    id: g.id,
    teacherId: g.teacher_id,
    subjectId: g.subject_id || null,
    grade: g.grade != null && g.grade !== "" ? Number(g.grade) : null,
    parentId: g.parent_id || null,
    name: g.name,
    position: Number(g.position) || 0,
    createdAt: new Date(g.created_at).getTime(),
  });
  const mapClass = (c) => ({
    id: c.id,
    name: c.name,
    grade: c.grade,
    section: c.section,
    joinCode: c.join_code,
    teacherId: c.teacher_id,
    createdAt: new Date(c.created_at).getTime(),
  });
  const mapStudent = (s) => {
    const lastName = s.last_name || "";
    const firstName = s.first_name || "";
    const name = s.name || fullStudentName(lastName, firstName);
    let last = lastName;
    let first = firstName;
    if ((!last || !first) && name) {
      const split = splitFullStudentName(name);
      if (!last) last = split.lastName;
      if (!first) first = split.firstName;
    }
    return {
      id: s.id,
      classId: s.class_id,
      lastName: last,
      firstName: first,
      name,
      username: s.username || "",
      studentNo: s.student_no,
      createdAt: new Date(s.created_at).getTime(),
    };
  };
  const mapAttempt = (a) => ({
    id: a.id,
    studentName: a.student_name,
    quizId: a.quiz_id,
    quizTitle: a.quiz_title,
    subject: a.subject,
    score: roundScoreValue(a.score),
    total: roundScoreValue(a.total),
    details: normalizeAttemptDetails(a.details),
    date: new Date(a.date).getTime(),
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setSaveError("");
    if (!isSupabaseConfigured || !supabase) {
      setSaveError(
        "Supabase тохиргоо дутуу байна. .env.example-ийг .env болгон хуулж, Project URL болон anon key-ээ оруулна уу. Дараа нь dev server-ээ дахин асаана (Ctrl+C, npm run dev)."
      );
      setLoading(false);
      return;
    }
    try {
      const [lessonsRes, quizzesRes, attemptsRes, classesRes, studentsRes, subjectsRes, grantsRes] = await Promise.all([
        supabase.from("lessons").select("*").order("created_at", { ascending: false }),
        supabase.from("quizzes").select("*").order("created_at", { ascending: false }),
        supabase.from("attempts").select("*").order("date", { ascending: false }),
        supabase.from("classes").select("*").order("created_at", { ascending: false }),
        supabase.from("students").select("*").order("student_no", { ascending: true }),
        supabase.from("subjects").select("*").order("created_at", { ascending: true }),
        supabase.from("quiz_retake_grants").select("*").order("granted_at", { ascending: false }),
      ]);
      if (lessonsRes.error || quizzesRes.error || attemptsRes.error) {
        throw lessonsRes.error || quizzesRes.error || attemptsRes.error;
      }
      setLessons((lessonsRes.data || []).map(mapLesson));
      setQuizzes((quizzesRes.data || []).map(mapQuiz));
      setAttempts((attemptsRes.data || []).map(mapAttempt));
      if (!classesRes.error) {
        setClasses((classesRes.data || []).map(mapClass));
      } else if (classesRes.error.code !== "42P01" && !classesRes.error.message?.includes("does not exist")) {
        setClasses([]);
      }
      if (!studentsRes.error) {
        setStudents((studentsRes.data || []).map(mapStudent));
      } else {
        setStudents([]);
      }
      if (!subjectsRes.error) {
        setSubjects((subjectsRes.data || []).map(mapSubject));
      } else {
        setSubjects([]);
        setSaveError("Заах хичээлийн жагсаалт ачаалагдсангүй. Supabase SQL Editor-т supabase-subjects.sql-ийг Run хийнэ үү.");
      }
      if (!grantsRes.error) {
        setRetakeGrants((grantsRes.data || []).map(mapRetakeGrant));
      } else {
        setRetakeGrants([]);
      }
      const drillsRes = await supabase.from("typing_drills").select("*");
      if (!drillsRes.error) {
        const drillRows = drillsRes.data || [];
        setShowTypingKeyboard(typingKeyboardVisible(drillRows.find((row) => row.id === TYPING_KEYBOARD_ID)));
        setTypingOverrides(drillRows.filter((row) => row.id !== TYPING_KEYBOARD_ID).map(mapTypingDrill));
        setTypingTableMissing(false);
      } else if (typingTableMissingError(drillsRes.error)) {
        setTypingOverrides([]);
        setTypingTableMissing(true);
      } else {
        setTypingOverrides([]);
      }
      const groupsRes = await supabase.from("lesson_groups").select("*").order("position", { ascending: true });
      if (!groupsRes.error) {
        setLessonGroups((groupsRes.data || []).map(mapLessonGroup));
        setLessonGroupsMissing(false);
      } else if (lessonGroupMissingError(groupsRes.error)) {
        setLessonGroups([]);
        setLessonGroupsMissing(true);
      } else {
        setLessonGroups([]);
      }
    } catch (e) {
      setSaveError("Дата ачаалахад алдаа гарлаа. Supabase тохиргоогоо шалгана уу.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setLessonForm((f) => {
      if (!subjects.length) {
        return f.subject || f.subjectId ? { ...f, subject: "", subjectId: null, grade: null } : f;
      }
      if (f.subjectId && subjects.some((s) => s.id === f.subjectId)) return f;
      const matches = subjects.filter((s) => s.name === f.subject);
      if (matches.length === 1) {
        return {
          ...f,
          subject: matches[0].name,
          subjectId: matches[0].id,
          grade: matches[0].grade ?? null,
          groupId: f.subjectId === matches[0].id ? f.groupId : null,
        };
      }
      if (f.subject && matches.length > 1) return { ...f, subjectId: null, grade: null, groupId: null };
      const ranked = [...subjects].sort((a, b) => (a.grade || 99) - (b.grade || 99) || a.name.localeCompare(b.name, "mn"));
      const picked = ranked[0];
      return { ...f, subject: picked.name, subjectId: picked.id, grade: picked.grade ?? null, groupId: null };
    });
    setQuizForm((f) => {
      const quizNames = quizSubjectNames(teacherUser?.headerTitle, subjects);
      if (f.subject && (quizNames.includes(f.subject) || editingQuizId)) return f;
      if (!quizNames.length) return f.subject && editingQuizId ? f : { ...f, subject: "" };
      if (!f.subject) return { ...f, subject: quizNames[0] };
      return f;
    });
  }, [subjects, editingQuizId, teacherUser?.headerTitle]);

  useEffect(() => {
    const onPageShow = (e) => {
      if (!e.persisted) return;
      if (role !== "teacher") return;
      setTeacherTab("home");
      setQuizEditorOpen(false);
      setEditingQuizId(null);
      setQuizForm(emptyQuizForm());
    };
    const onBeforeUnload = (e) => {
      if (role === "student" && studentTab === "quiz") {
        e.preventDefault();
        e.returnValue = "";
        return;
      }
      if (role !== "teacher" || !quizEditorOpen) return;
      if (!quizFormIsDirty(quizForm, editingQuizId)) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [role, quizEditorOpen, quizForm, editingQuizId, studentTab]);

  useEffect(() => {
    if (role !== "teacher") return undefined;

    const applyHash = () => {
      const raw = (window.location.hash || "").replace(/^#\/?/, "");
      if (!raw || raw === "home") {
        setTeacherTab("home");
        setQuizEditorOpen(false);
        return;
      }
      if (raw === "quiz/edit") {
        setTeacherTab("quiz");
        setQuizEditorOpen(false);
        return;
      }
      if (raw === "quiz" || raw === "class" || raw === "lesson" || raw === "results" || raw === "header" || raw === "tulaan") {
        setTeacherTab(raw);
        setQuizEditorOpen(false);
        return;
      }
      setTeacherTab("home");
      setQuizEditorOpen(false);
    };

    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [role]);

  useEffect(() => {
    if (role !== "teacher") return;
    let next = "#/home";
    if (teacherTab === "quiz" && quizEditorOpen) next = "#/quiz/edit";
    else if (teacherTab === "quiz") next = "#/quiz";
    else if (teacherTab === "class") next = "#/class";
    else if (teacherTab === "lesson") next = "#/lesson";
    else if (teacherTab === "results") next = "#/results";
    else if (teacherTab === "tulaan") next = "#/tulaan";
    else if (teacherTab === "header") next = "#/header";
    if (window.location.hash !== next) {
      history.replaceState(null, "", `${window.location.pathname}${window.location.search}${next}`);
    }
  }, [role, teacherTab, quizEditorOpen]);

  useEffect(() => {
    if (!supabase) return undefined;

    let cancelled = false;
    let fetchingFull = false;

    const refreshQuizzesSilent = async () => {
      if (fetchingFull) return;
      fetchingFull = true;
      try {
        const { data, error } = await supabase
          .from("quizzes")
          .select("*")
          .order("created_at", { ascending: false });
        if (cancelled || error || !data) return;
        setQuizzes(data.map(mapQuiz));
      } finally {
        fetchingFull = false;
      }
    };

    const refreshOpenFlags = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const { data, error } = await supabase.from("quizzes").select("id, is_open");
      if (cancelled || error || !data) return;
      let needFull = false;
      setQuizzes((list) => {
        const known = new Set(list.map((q) => q.id));
        const incoming = new Set(data.map((r) => r.id));
        if (
          known.size !== incoming.size ||
          data.some((r) => !known.has(r.id)) ||
          list.some((q) => !incoming.has(q.id))
        ) {
          needFull = true;
          return list;
        }
        let changed = false;
        const next = list.map((q) => {
          const row = data.find((r) => r.id === q.id);
          const isOpen = Boolean(row?.is_open);
          if (q.isOpen === isOpen) return q;
          changed = true;
          return { ...q, isOpen };
        });
        return changed ? next : list;
      });
      if (needFull) await refreshQuizzesSilent();
    };

    const applyOpen = (row) => {
      if (!row?.id) return;
      setQuizzes((list) => {
        const i = list.findIndex((q) => q.id === row.id);
        if (i === -1) {
          return row.title != null ? [mapQuiz(row), ...list] : list;
        }
        if (typeof row.is_open !== "boolean" || list[i].isOpen === Boolean(row.is_open)) return list;
        const next = list.slice();
        next[i] = { ...list[i], isOpen: Boolean(row.is_open) };
        return next;
      });
    };

    const channel = supabase
      .channel("quizzes-live")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "quizzes" }, (payload) => {
        applyOpen(payload.new);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "quizzes" }, (payload) => {
        if (payload.new?.id) setQuizzes((list) => [mapQuiz(payload.new), ...list.filter((q) => q.id !== payload.new.id)]);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "quizzes" }, (payload) => {
        const id = payload.old?.id;
        if (id) setQuizzes((list) => list.filter((q) => q.id !== id));
      })
      .subscribe();

    const refreshRetakeGrants = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const { data, error } = await supabase
        .from("quiz_retake_grants")
        .select("*")
        .order("granted_at", { ascending: false });
      if (cancelled || error) return;
      setRetakeGrants((data || []).map(mapRetakeGrant));
    };

    const pollId = setInterval(() => {
      refreshOpenFlags();
      refreshRetakeGrants();
    }, 2000);
    refreshOpenFlags();
    refreshRetakeGrants();
    const onVis = () => {
      if (document.visibilityState === "visible") {
        refreshOpenFlags();
        refreshRetakeGrants();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVis);
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!supabase || role !== "teacher" || teacherTab !== "results") return undefined;
    let cancelled = false;
    const tick = async () => {
      const { data, error } = await supabase.from("attempts").select("*").order("date", { ascending: false });
      if (cancelled || error || !data) return;
      setAttempts(data.map(mapAttempt));
    };
    const id = setInterval(tick, 3000);
    tick();
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [role, teacherTab]);

  useEffect(() => {
    if (!activeQuiz?.id) return;
    const live = quizzes.find((q) => q.id === activeQuiz.id);
    if (!live) return;
    if (live.isOpen === activeQuiz.isOpen) return;
    setActiveQuiz((prev) => (prev && prev.id === live.id ? { ...prev, isOpen: live.isOpen } : prev));
  }, [quizzes, activeQuiz?.id, activeQuiz?.isOpen]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      const account = teacherAccountFromUser(session?.user);
      if (account) {
        setTeacherUser(account);
        loadAll();
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const account = teacherAccountFromUser(session?.user);
      if (account) {
        setTeacherUser(account);
        if (_event === "SIGNED_IN") loadAll();
      } else {
        setTeacherUser(null);
        setClasses([]);
        setStudents([]);
        setSubjects([]);
        setActiveClassId(null);
      }
    });
    return () => subscription.unsubscribe();
  }, [loadAll]);

  const enterStudentSession = useCallback(async (data) => {
    if (!data?.id && !data?.username) return;
    const session = studentSessionFromRow(data);
    try {
      sessionStorage.removeItem(LOGIN_REQUEST_KEY);
    } catch {
      // ignore
    }
    setStudentLoginRequest(null);
    setStudentLoginError("");
    setStudentSession(session);
    setStudentName(session.name);
    setNameInput("");
    setShowNamePrompt(false);
    setRole("student");
    if (supabase) {
      const { data: quizRows } = await supabase.from("quizzes").select("*").order("created_at", { ascending: false });
      if (quizRows) setQuizzes(quizRows.map(mapQuiz));
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    try {
      const raw = sessionStorage.getItem(LOGIN_REQUEST_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved?.id) {
        setStudentLoginRequest(saved);
        setShowNamePrompt(true);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!supabase || role !== null || !studentLoginRequest?.id) return undefined;
    let cancelled = false;

    const tick = async () => {
      const { data, error } = await supabase.rpc("get_student_login_request", {
        p_request_id: studentLoginRequest.id,
      });
      if (cancelled) return;
      if (error) {
        if (loginRequestMissing(error)) {
          setStudentLoginError("Нэвтрэх зөвшөөрлийн хүснэгт байхгүй. Supabase SQL Editor-т supabase-student-login-approval.sql-ийг Run хийнэ үү.");
        }
        return;
      }
      const payload = data && typeof data === "object" ? data : null;
      if (!payload) return;
      if (payload.status === "approved" && payload.student) {
        await enterStudentSession(payload.student);
        return;
      }
      if (payload.status === "rejected" || payload.status === "cancelled" || payload.status === "expired") {
        try {
          sessionStorage.removeItem(LOGIN_REQUEST_KEY);
        } catch {
          // ignore
        }
        setStudentLoginRequest(null);
        setStudentLoginError(loginStatusMessage(payload.status));
        setShowNamePrompt(true);
      }
    };

    tick();
    const id = setInterval(tick, 1500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [role, studentLoginRequest?.id, enterStudentSession]);

  const loadLoginRequests = useCallback(async () => {
    if (!supabase || !teacherUser) return;
    const { data, error } = await supabase
      .from("student_login_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    if (error) {
      if (!loginRequestMissing(error)) setLoginRequests([]);
      return;
    }
    setLoginRequests((data || []).map(mapLoginRequest));
  }, [teacherUser]);

  useEffect(() => {
    if (!supabase || !teacherUser) {
      setLoginRequests([]);
      return undefined;
    }
    loadLoginRequests();
    const pollId = setInterval(loadLoginRequests, 2000);
    const channel = supabase
      .channel("login-requests-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "student_login_requests" },
        () => {
          loadLoginRequests();
        }
      )
      .subscribe();
    const onVis = () => {
      if (document.visibilityState === "visible") loadLoginRequests();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVis);
      supabase.removeChannel(channel);
    };
  }, [teacherUser, loadLoginRequests]);

  async function handleTeacherClick() {
    setShowNamePrompt(false);
    setTeacherLoginError("");
    if (studentLoginRequest?.id) {
      await cancelStudentLoginWait();
    }
    if (teacherUser) {
      setRole("teacher");
      loadAll();
      return;
    }
    setShowTeacherLogin(true);
  }

  async function teacherLogin(e) {
    e?.preventDefault();
    if (!supabase || !teacherEmail.trim() || !teacherPassword) return;
    setTeacherLoginLoading(true);
    setTeacherLoginError("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: teacherEmail.trim(),
      password: teacherPassword,
    });
    setTeacherLoginLoading(false);
    if (error) {
      setTeacherLoginError(
        error.message.includes("Invalid login")
          ? "Имэйл эсвэл нууц үг буруу байна."
          : "Нэвтрэхэд алдаа гарлаа. Дахин оролдоно уу."
      );
      return;
    }
    setTeacherUser(teacherAccountFromUser(data.user));
    setTeacherPassword("");
    setShowTeacherLogin(false);
    setRole("teacher");
    // Нэвтэрсний дараа өөрийн ангиудыг дахин ачаална (RLS)
    loadAll();
  }

  async function uploadLessonFile(file) {
    if (!supabase || !teacherUser?.id) {
      setSaveError("Танилцуулга оруулахын тулд багшаар нэвтэрнэ үү.");
      return null;
    }
    const meta = lessonPresentationMeta(file);
    if (!meta) {
      setSaveError("Зөвхөн PowerPoint файл (.ppt, .pptx) оруулна.");
      return null;
    }
    if (file.size > LESSON_FILE_MAX) {
      setSaveError("Файлын хэмжээ 50MB-аас бага байх ёстой.");
      return null;
    }
    const path = `${teacherUser.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${meta.ext}`;
    const { error } = await supabase.storage.from("lesson-files").upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: meta.contentType,
    });
    if (error) {
      const msg = error.message || "";
      if (/bucket|not found|row-level security|policy/i.test(msg)) {
        setSaveError("Танилцуулгын хадгалалт тохироогүй байна. Supabase SQL Editor-т supabase-lesson-files.sql-ийг Run хийнэ үү.");
      } else if (/size|exceeded|too large/i.test(msg)) {
        setSaveError("Файл хэт том байна. 50MB-аас бага файл оруулна.");
      } else {
        setSaveError("Танилцуулга байршуулахад алдаа гарлаа.");
      }
      return null;
    }
    const { data } = supabase.storage.from("lesson-files").getPublicUrl(path);
    return { url: data.publicUrl, name: file.name, path };
  }

  async function addLesson() {
    if (lessonSaving) return;
    const title = lessonForm.title.trim();
    const chosen = subjects.find((s) => s.id === lessonForm.subjectId) || null;
    const subject = chosen?.name || "";
    const content = lessonForm.content.trim();
    const file = lessonForm.file;
    if (!title || !chosen || (!content && !file)) return;
    setLessonSaving(true);
    setSaveError("");
    let uploaded = null;
    if (file) {
      uploaded = await uploadLessonFile(file);
      if (!uploaded) {
        setLessonSaving(false);
        return;
      }
    }
    const group = lessonGroups.find((item) => item.id === lessonForm.groupId && (item.subjectId === chosen.id || (!item.subjectId && item.grade === chosen.grade))) || null;
    const row = {
      title,
      subject,
      subject_id: chosen.id,
      grade: chosen.grade ?? null,
      content: content || "",
    };
    if (group) row.group_id = group.id;
    if (uploaded) {
      row.file_url = uploaded.url;
      row.file_name = uploaded.name;
      row.file_path = uploaded.path;
    }
    const { data, error } = await supabase.from("lessons").insert(row).select().single();
    setLessonSaving(false);
    if (error) {
      if (uploaded?.path) {
        await supabase.storage.from("lesson-files").remove([uploaded.path]);
      }
      const msg = error.message || "";
      if (error.code === "PGRST204" && /group_id/i.test(msg)) {
        setSaveError("Бүлэг хадгалах багана байхгүй. Supabase SQL Editor-т supabase-lesson-groups.sql-ийг Run хийнэ үү.");
      } else if (error.code === "PGRST204" || /subject_id/i.test(msg)) {
        setSaveError("Материалыг ангиар салгах багана байхгүй. Supabase SQL Editor-т supabase-lessons-subject.sql-ийг Run хийнэ үү.");
      } else if (/file_url|schema cache|column/i.test(msg)) {
        setSaveError("Танилцуулга хадгалах багана байхгүй. Supabase SQL Editor-т supabase-lesson-files.sql-ийг Run хийнэ үү.");
      } else if (error.code === "42501" || msg.includes("policy")) {
        setSaveError("Эрх хүрэлцэхгүй байна. Багшаар нэвтэрсэн эсэхээ шалгана уу.");
      } else {
        setSaveError("Хичээл хадгалахад алдаа гарлаа.");
      }
      return;
    }
    setLessons((prev) => [mapLesson(data), ...prev]);
    setLessonForm((f) => ({ ...f, title: "", content: "", file: null }));
  }

  async function addSubject(rawName, grade) {
    const name = String(rawName || "").trim();
    const gradeNum = Number(grade);
    if (!name) return { error: "Хичээлийн нэрээ бичнэ үү." };
    if (![6, 7, 8, 9, 10, 11, 12].includes(gradeNum)) {
      const message = "6–12-р анги сонгоно уу.";
      setSaveError(message);
      return { error: message };
    }
    if (!supabase || !teacherUser?.id) {
      const message = "Хичээл үүсгэхийн тулд багшаар нэвтэрнэ үү.";
      setSaveError(message);
      return { error: message };
    }
    if (subjects.some((s) => Number(s.grade) === gradeNum && String(s.name || "").toLowerCase() === name.toLowerCase())) {
      const message = "Энэ ангид ийм нэртэй хичээл байна.";
      setSaveError(message);
      return { error: message };
    }
    let { data, error } = await supabase
      .from("subjects")
      .insert({ teacher_id: teacherUser.id, name, grade: gradeNum })
      .select()
      .single();
    if (error && (error.code === "PGRST204" || /column .*grade|grade/i.test(error.message || ""))) {
      ({ data, error } = await supabase
        .from("subjects")
        .insert({ teacher_id: teacherUser.id, name })
        .select()
        .single());
    }
    if (error) {
      const raw = error.message || "";
      let message = "Хичээл үүсгэхэд алдаа гарлаа.";
      if (error.code === "23505" || /subjects_teacher_name_key/i.test(raw)) {
        const otherGrade = subjects.find((s) => String(s.name || "").toLowerCase() === name.toLowerCase() && Number(s.grade) !== gradeNum);
        message = otherGrade
          ? `${otherGrade.grade ? `${otherGrade.grade}-р ангид` : "Өөр ангид"} ижил нэртэй хичээл байна. Өөр ангид нэмэхийн тулд Supabase SQL Editor-т supabase-subjects.sql-ийг дахин Run хийнэ үү.`
          : "Ижил нэртэй хичээл аль хэдийн байна. Өөр ангид нэмэхийн тулд Supabase SQL Editor-т supabase-subjects.sql-ийг дахин Run хийнэ үү.";
      } else if (error.code === "42501" || /policy|permission|row-level security/i.test(raw)) {
        message = "Хичээл үүсгэх эрх хүрэлцэхгүй. Supabase SQL Editor-т supabase-subjects.sql-ийг Run хийнэ үү.";
      } else if (error.code === "PGRST204" || /column .*grade/i.test(raw)) {
        message = "Ангийн багана байхгүй. Supabase SQL Editor-т supabase-subjects.sql-ийг Run хийнэ үү.";
      } else if (error.code === "42P01" || /schema cache/i.test(raw) || /relation .*subjects.* does not exist/i.test(raw)) {
        message = "Хичээлийн хүснэгт байхгүй. Supabase SQL Editor-т supabase-subjects.sql-ийг Run хийнэ үү.";
      }
      setSaveError(message);
      return { error: message };
    }
    setSaveError("");
    if (!data?.id) {
      const message = "Хичээл хадгалагдсан эсэхийг шалгаж чадсангүй. Жагсаалтыг дахин ачаална уу.";
      setSaveError(message);
      return { error: message };
    }
    const mapped = mapSubject(data);
    setSubjects((prev) => [...prev, mapped].sort((a, b) => a.createdAt - b.createdAt));
    setLessonForm((f) => ({ ...f, subject: mapped.name, subjectId: mapped.id, grade: mapped.grade ?? null }));
    setQuizForm((f) => (f.subject ? f : { ...f, subject: mapped.name }));
    return mapped;
  }

  async function updateSubjectGrade(id, grade) {
    const gradeNum = Number(grade);
    if (!id || ![6, 7, 8, 9, 10, 11, 12].includes(gradeNum)) return;
    const current = subjects.find((s) => s.id === id);
    if (!current) return;
    if (subjects.some((s) => s.id !== id && s.grade === gradeNum && s.name.toLowerCase() === current.name.toLowerCase())) {
      setSaveError("Энэ ангид ийм нэртэй хичээл байна.");
      return;
    }
    const prev = subjects;
    setSubjects((list) => list.map((s) => (s.id === id ? { ...s, grade: gradeNum } : s)));
    const { error } = await supabase.from("subjects").update({ grade: gradeNum }).eq("id", id);
    if (error) {
      setSubjects(prev);
      setSaveError(error.code === "PGRST204" || /grade/i.test(error.message || "")
        ? "Ангийн багана байхгүй. Supabase SQL Editor-т supabase-subjects-grade.sql-ийг Run хийнэ үү."
        : "Анги онооход алдаа гарлаа.");
      return;
    }
    const { error: lessonError } = await supabase.from("lessons").update({ grade: gradeNum }).eq("subject_id", id);
    if (!lessonError) {
      setLessons((list) => list.map((l) => (l.subjectId === id ? { ...l, grade: gradeNum } : l)));
    } else if (lessonError.code === "PGRST204" || /subject_id/i.test(lessonError.message || "")) {
      setSaveError("Материалыг ангиар салгах багана байхгүй. Supabase SQL Editor-т supabase-lessons-subject.sql-ийг Run хийнэ үү.");
    }
  }

  async function assignLessonSubject(lessonId, subjectId) {
    const subject = subjects.find((s) => s.id === subjectId);
    if (!lessonId || !subject) return;
    const prev = lessons;
    const current = lessons.find((l) => l.id === lessonId);
    setLessons((list) => list.map((l) => (
      l.id === lessonId
        ? { ...l, subjectId: subject.id, subject: subject.name, grade: subject.grade ?? null, groupId: null }
        : l
    )));
    const patch = {
      subject_id: subject.id,
      subject: subject.name,
      grade: subject.grade ?? null,
    };
    if (current?.groupId) patch.group_id = null;
    const { error } = await supabase.from("lessons").update(patch).eq("id", lessonId);
    if (error) {
      setLessons(prev);
      setSaveError(error.code === "PGRST204" || /subject_id/i.test(error.message || "")
        ? "Материалыг ангиар салгах багана байхгүй. Supabase SQL Editor-т supabase-lessons-subject.sql-ийг Run хийнэ үү."
        : "Материалыг хичээлд холбоход алдаа гарлаа.");
    }
  }

  async function deleteSubject(id) {
    const prev = subjects;
    const removed = subjects.find((s) => s.id === id);
    const next = subjects.filter((s) => s.id !== id);
    setSubjects(next);
    const prevLessons = lessons;
    const prevGroups = lessonGroups;
    if (removed) {
      const fallback = next[0] || null;
      setLessonForm((f) => {
        const affected = f.subjectId === removed.id || (!f.subjectId && f.subject === removed.name);
        if (!affected) return f;
        return {
          ...f,
          subject: fallback?.name || "",
          subjectId: fallback?.id || null,
          grade: fallback?.grade ?? null,
        };
      });
      setQuizForm((f) => {
        if (editingQuizId) return f;
        const quizNames = quizSubjectNames(teacherUser?.headerTitle, next);
        if (f.subject && quizNames.includes(f.subject)) return f;
        return { ...f, subject: quizNames[0] || "" };
      });
      setLessons((list) => list.map((l) => (l.subjectId === id ? { ...l, subjectId: null, groupId: null } : l)));
      setLessonGroups((list) => list.filter((g) => g.subjectId !== id));
    }
    const { error } = await supabase.from("subjects").delete().eq("id", id);
    if (error) {
      setSaveError("Хичээл устгахад алдаа гарлаа.");
      setSubjects(prev);
      setLessons(prevLessons);
      setLessonGroups(prevGroups);
    }
  }

  async function addLessonGroup({ grade, parentId = null, name: rawName }) {
    const name = String(rawName || "").trim();
    const gradeNum = Number(grade);
    if (!name || ![6, 7, 8, 9, 10, 11, 12].includes(gradeNum)) return null;
    if (!teacherUser?.id) {
      setSaveError("Бүлэг үүсгэхийн тулд багшаар нэвтэрнэ үү.");
      return null;
    }
    const parent = parentId ? lessonGroups.find((g) => g.id === parentId) : null;
    if (parentId && !parent) return null;
    const siblings = lessonGroups.filter((g) => (parent
      ? g.parentId === parent.id
      : !g.parentId && !g.subjectId && g.grade === gradeNum));
    if (siblings.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
      setSaveError(parent ? "Энэ бүлэгт ийм дэд бүлэг байна." : "Энэ ангид ийм бүлэг байна.");
      return null;
    }
    const position = siblings.reduce((max, g) => Math.max(max, g.position), 0) + 1;
    const { data, error } = await supabase.from("lesson_groups").insert({
      teacher_id: teacherUser.id,
      subject_id: null,
      grade: parent?.grade ?? gradeNum,
      parent_id: parent?.id || null,
      name,
      position,
    }).select().single();
    if (error) {
      if (lessonGroupMissingError(error)) {
        setLessonGroupsMissing(true);
        setSaveError("Бүлгийг хичээлгүй үүсгэхийн тулд Supabase SQL Editor-т supabase-lesson-groups.sql-ийг дахин Run хийнэ үү.");
      } else if (error.code === "23505") {
        setSaveError(parent ? "Энэ бүлэгт ийм дэд бүлэг байна." : "Энэ ангид ийм бүлэг байна.");
      } else {
        setSaveError("Бүлэг нэмэхэд алдаа гарлаа.");
      }
      return null;
    }
    const mapped = mapLessonGroup(data);
    setLessonGroups((prev) => [...prev, mapped].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "mn")));
    setSaveError("");
    return mapped;
  }

  async function renameLessonGroup(id, rawName) {
    const name = String(rawName || "").trim();
    const current = lessonGroups.find((g) => g.id === id);
    if (!current || !name || name === current.name) return;
    const duplicate = lessonGroups.some((g) => {
      if (g.id === id || g.name.toLowerCase() !== name.toLowerCase()) return false;
      if (current.parentId) return g.parentId === current.parentId;
      if (current.subjectId) return g.subjectId === current.subjectId && !g.parentId;
      return !g.parentId && !g.subjectId && g.grade === current.grade;
    });
    if (duplicate) {
      setSaveError(current.parentId ? "Энэ бүлэгт ийм дэд бүлэг байна." : "Энэ ангид ийм бүлэг байна.");
      return;
    }
    const prev = lessonGroups;
    setLessonGroups((list) => list.map((g) => (g.id === id ? { ...g, name } : g)));
    const { error } = await supabase.from("lesson_groups").update({ name }).eq("id", id);
    if (error) {
      setLessonGroups(prev);
      setSaveError(lessonGroupMissingError(error)
        ? "Бүлгийн хүснэгт байхгүй. Supabase SQL Editor-т supabase-lesson-groups.sql-ийг Run хийнэ үү."
        : "Бүлгийн нэрийг засахад алдаа гарлаа.");
    }
  }

  async function deleteLessonGroup(id) {
    const prevGroups = lessonGroups;
    const prevLessons = lessons;
    const removedIds = new Set([id, ...descendantGroupIds(lessonGroups, id)]);
    setLessonGroups((list) => list.filter((g) => !removedIds.has(g.id)));
    setLessons((list) => list.map((l) => (removedIds.has(l.groupId) ? { ...l, groupId: null } : l)));
    const { error } = await supabase.from("lesson_groups").delete().eq("id", id);
    if (error) {
      setLessonGroups(prevGroups);
      setLessons(prevLessons);
      setSaveError("Бүлэг устгахад алдаа гарлаа.");
    }
  }

  async function moveLessonToGroup(lessonId, groupId) {
    const nextGroupId = groupId || null;
    const prev = lessons;
    setLessons((list) => list.map((l) => (l.id === lessonId ? { ...l, groupId: nextGroupId } : l)));
    const { error } = await supabase.from("lessons").update({ group_id: nextGroupId }).eq("id", lessonId);
    if (error) {
      setLessons(prev);
      setSaveError(lessonGroupMissingError(error)
        ? "Бүлэг хадгалах багана байхгүй. Supabase SQL Editor-т supabase-lesson-groups.sql-ийг Run хийнэ үү."
        : "Материалыг бүлэгт оруулахад алдаа гарлаа.");
    }
  }

  async function deleteLesson(id) {
    const lesson = lessons.find((l) => l.id === id);
    const prev = lessons;
    setLessons(lessons.filter((l) => l.id !== id));
    const { error } = await supabase.from("lessons").delete().eq("id", id);
    if (error) {
      setSaveError("Хичээл устгахад алдаа гарлаа.");
      setLessons(prev);
      return;
    }
    if (lesson?.filePath) {
      await supabase.storage.from("lesson-files").remove([lesson.filePath]);
    }
  }

  function updateQuestion(idx, field, value) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => (i === idx ? { ...normalizeQuestion(q), [field]: value } : q));
      return { ...f, questions };
    });
  }

  function updateQuestionType(idx, type) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => (i === idx ? applyQuestionType(normalizeQuestion(q), type) : q));
      return { ...f, questions };
    });
  }

  function toggleQuestionCorrect(qi, oi) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        if (nq.type === "multi") {
          const has = nq.corrects.includes(oi);
          const corrects = has ? nq.corrects.filter((n) => n !== oi) : [...nq.corrects, oi].sort((a, b) => a - b);
          return { ...nq, corrects, correct: corrects[0] ?? 0 };
        }
        return { ...nq, correct: oi };
      });
      return { ...f, questions };
    });
  }

  function updateOpenAnswer(qi, ai, value) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        const answers = (nq.answers.length ? nq.answers : [""]).map((item, idx) => (idx === ai ? value : item));
        return { ...nq, answers };
      });
      return { ...f, questions };
    });
  }

  function addOpenAnswer(qi) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        return { ...nq, answers: [...(nq.answers.length ? nq.answers : [""]), ""] };
      });
      return { ...f, questions };
    });
  }

  function removeOpenAnswer(qi, ai) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        const answers = nq.answers.filter((_, idx) => idx !== ai);
        return { ...nq, answers: answers.length ? answers : [""] };
      });
      return { ...f, questions };
    });
  }

  function updatePairSide(qi, pi, side, field, value) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        const pairs = nq.pairs.map((pair, idx) => {
          if (idx !== pi) return pair;
          return { ...pair, [side]: { ...pair[side], [field]: value } };
        });
        return { ...nq, pairs };
      });
      return { ...f, questions };
    });
  }

  function addPair(qi) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        if (nq.pairs.length >= 6) return nq;
        return { ...nq, pairs: [...nq.pairs, emptyPair()] };
      });
      return { ...f, questions };
    });
  }

  function removePair(qi, pi) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        if (nq.pairs.length <= 2) return nq;
        return { ...nq, pairs: nq.pairs.filter((_, idx) => idx !== pi) };
      });
      return { ...f, questions };
    });
  }

  function updateOrderItem(qi, ii, field, value) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        const items = nq.items.map((item, idx) => (idx === ii ? { ...item, [field]: value } : item));
        return { ...nq, items };
      });
      return { ...f, questions };
    });
  }

  function addOrderItem(qi) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        if (nq.items.length >= 6) return nq;
        return { ...nq, items: [...nq.items, emptyOption()] };
      });
      return { ...f, questions };
    });
  }

  function removeOrderItem(qi, ii) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qi) return q;
        const nq = normalizeQuestion(q);
        if (nq.items.length <= 2) return nq;
        return { ...nq, items: nq.items.filter((_, idx) => idx !== ii) };
      });
      return { ...f, questions };
    });
  }

  function updateOption(qIdx, optIdx, value) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qIdx) return q;
        const nq = normalizeQuestion(q);
        const options = nq.options.map((o, oi) => (oi === optIdx ? { ...o, text: value } : o));
        return { ...nq, options };
      });
      return { ...f, questions };
    });
  }

  function updateOptionImage(qIdx, optIdx, imageUrl) {
    setQuizForm((f) => {
      const questions = f.questions.map((q, i) => {
        if (i !== qIdx) return q;
        const nq = normalizeQuestion(q);
        const options = nq.options.map((o, oi) => (oi === optIdx ? { ...o, imageUrl: imageUrl || "" } : o));
        return { ...nq, options };
      });
      return { ...f, questions };
    });
  }

  function addQuestionToForm() {
    setQuizForm((f) => ({ ...f, questions: [...f.questions, emptyQuestion()] }));
  }

  function removeQuestionFromForm(idx) {
    setQuizForm((f) => {
      if (f.questions.length <= 1) return f;
      return { ...f, questions: f.questions.filter((_, i) => i !== idx) };
    });
  }

  function quizFormValid() {
    if (!quizForm.title.trim()) return false;
    if (!quizForm.subject.trim()) return false;
    if (!(Number(quizForm.durationMinutes) > 0)) return false;
    if (!quizForm.classId && !(Number(quizForm.grade) > 0)) return false;
    return quizForm.questions.every(
      (q) =>
        questionHasContent(q) &&
        questionPointsValid(q) &&
        questionAnswersValid(q)
    );
  }

  function quizFormMissingHints() {
    const hints = [];
    if (!quizForm.title.trim()) hints.push("Шалгалтын гарчиг оруулна");
    if (!quizForm.subject.trim()) hints.push("Судлагдахуун сонгоно. Эхлээд багшийн мэдээлэлд судлагдахуун нэмнэ");
    if (!(Number(quizForm.durationMinutes) > 0)) hints.push("Шалгалтын хугацаа (минут) оруулна");
    if (!quizForm.classId && !(Number(quizForm.grade) > 0)) {
      hints.push(classes.length ? "Шалгалт харагдах ангийг сонгоно" : "Түвшин (анги) сонгоно, эсвэл эхлээд анги үүсгэнэ");
    }
    quizForm.questions.forEach((q, qi) => {
      const nq = normalizeQuestion(q);
      if (!questionHasContent(nq)) {
        hints.push(`Асуулт ${qi + 1}: текст эсвэл зураг оруулна`);
      }
      if (!questionPointsValid(q)) {
        hints.push(`Асуулт ${qi + 1}: оноо 1–1000 хооронд оруулна`);
      }
      if (nq.type === "open") {
        if (!filledOpenAnswers(nq).length) hints.push(`Асуулт ${qi + 1}: задгай хариултын зөв утгыг оруулна`);
      } else if (nq.type === "boolean") {
        if (nq.correct !== 0 && nq.correct !== 1) hints.push(`Асуулт ${qi + 1}: Үнэн эсвэл Худал гэж тэмдэглэнэ`);
      } else if (nq.type === "match") {
        nq.pairs.forEach((pair, pi) => {
          if (!optionHasContent(pair.left) || !optionHasContent(pair.right)) {
            hints.push(`Асуулт ${qi + 1}: ${pi + 1}-р хосын хоёр талыг бөглөнө`);
          }
        });
      } else if (nq.type === "order") {
        nq.items.forEach((item, ii) => {
          if (!optionHasContent(item)) hints.push(`Асуулт ${qi + 1}: ${ii + 1}-р эрэмбийн мөрийг бөглөнө`);
        });
      } else {
        nq.options.forEach((opt, oi) => {
          if (!optionHasContent(opt)) {
            hints.push(`Асуулт ${qi + 1}: ${LETTERS[oi]} сонголт (текст эсвэл зураг) оруулна`);
          }
        });
        if (nq.type === "multi" && !nq.corrects.length) {
          hints.push(`Асуулт ${qi + 1}: нэгээс олон зөв хариулт тэмдэглэнэ`);
        }
      }
    });
    return hints;
  }

  async function uploadQuizImage(file) {
    if (!supabase || !teacherUser?.id) {
      setSaveError("Зураг оруулахын тулд багшаар нэвтэрнэ үү.");
      return null;
    }
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      setSaveError("Зөвхөн JPG, PNG, WEBP, GIF зураг оруулна.");
      return null;
    }
    if (file.size > 3 * 1024 * 1024) {
      setSaveError("Зургийн хэмжээ 3MB-аас бага байх ёстой.");
      return null;
    }
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${teacherUser.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from("quiz-images").upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });
    if (error) {
      const msg = error.message || "";
      if (/bucket|not found|row-level security|policy/i.test(msg)) {
        setSaveError("Зургийн хадгалалт тохироогүй байна. Supabase SQL Editor-т supabase-quiz-images.sql-ийг Run хийнэ үү.");
      } else {
        setSaveError("Зураг байршуулахад алдаа гарлаа.");
      }
      return null;
    }
    setSaveError("");
    const { data } = supabase.storage.from("quiz-images").getPublicUrl(path);
    return data.publicUrl;
  }

  async function changeTeacherAvatar(file) {
    if (!file || !supabase || !teacherUser?.id) return;
    setAvatarBusy(true);
    const url = await uploadQuizImage(file);
    if (!url) {
      setAvatarBusy(false);
      return;
    }
    const { error } = await supabase.auth.updateUser({ data: { avatar_url: url } });
    setAvatarBusy(false);
    if (error) {
      setSaveError("Профайл зураг хадгалахад алдаа гарлаа.");
      return;
    }
    setTeacherUser((prev) => (prev ? { ...prev, avatarUrl: url } : prev));
  }

  async function saveHeaderSettings({ name, title, subtitle }) {
    if (!supabase || !teacherUser?.id) return;
    const headerName = name.trim().slice(0, 80);
    const headerTitle = formatHeaderSubjects(parseHeaderSubjects(title));
    const headerSubtitle = subtitle.trim() === HEADER_SUBTITLE_DEFAULT ? "" : subtitle.trim().slice(0, 160);
    setHeaderSaving(true);
    setSaveError("");
    const { error } = await supabase.auth.updateUser({
      data: { header_name: headerName, header_title: headerTitle, header_subtitle: headerSubtitle },
    });
    setHeaderSaving(false);
    if (error) {
      setSaveError("Толгойн тохиргоо хадгалахад алдаа гарлаа.");
      return;
    }
    setTeacherUser((prev) => (prev ? { ...prev, headerName, headerTitle, headerSubtitle } : prev));
    setTeacherTab("home");
  }

  function resetQuizForm() {
    setEditingQuizId(null);
    const only = classes.length === 1 ? classes[0] : null;
    setQuizForm({
      ...emptyQuizForm(),
      subject: quizSubjectNames(teacherUser?.headerTitle, subjects)[0] || "",
      classId: only?.id || "",
      grade: only?.grade ?? "",
    });
  }

  function startEditQuiz(quiz) {
    if (!quiz) return;
    const questions = (quiz.questions || []).map(normalizeQuestion);
    setEditingQuizId(quiz.id);
    setQuizForm({
      title: quiz.title || "",
      subject: quiz.subject || quizSubjectNames(teacherUser?.headerTitle, subjects)[0] || "",
      durationMinutes: Number(quiz.durationMinutes) > 0 ? Number(quiz.durationMinutes) : 30,
      classId: quiz.classId || "",
      grade: quiz.grade ?? "",
      forGrade: Boolean(quiz.forGrade),
      questions: questions.length ? questions : [emptyQuestion()],
    });
  }

  async function saveQuiz() {
    if (!quizFormValid()) return false;
    const questions = quizForm.questions.map((q) => {
      const nq = normalizeQuestion(q);
      return {
        text: normalizeRichText(nq.text),
        imageUrl: nq.imageUrl,
        type: nq.type,
        options: nq.type === "open" || nq.type === "match" || nq.type === "order" ? [] : nq.options.map((o) => ({ text: nq.type === "boolean" ? o.text : normalizeRichText(o.text), imageUrl: o.imageUrl })),
        correct: nq.correct,
        corrects: nq.corrects,
        answers: nq.type === "open" ? filledOpenAnswers(nq) : [],
        pairs: nq.type === "match" ? nq.pairs.map((pair) => ({
          left: { text: normalizeRichText(pair.left.text), imageUrl: pair.left.imageUrl },
          right: { text: normalizeRichText(pair.right.text), imageUrl: pair.right.imageUrl },
        })) : [],
        items: nq.type === "order" ? nq.items.map((item) => ({ text: normalizeRichText(item.text), imageUrl: item.imageUrl })) : [],
        points: nq.points,
      };
    });
    const durationMinutes = Math.max(1, Math.round(Number(quizForm.durationMinutes) || 30));
    const selectedClass = classes.find((c) => c.id === quizForm.classId) || null;
    const grade = selectedClass
      ? selectedClass.grade
      : (Number(quizForm.grade) > 0 ? Number(quizForm.grade) : null);
    const payload = {
      title: quizForm.title,
      subject: quizForm.subject,
      questions,
      duration_minutes: durationMinutes,
      class_id: selectedClass?.id || null,
      grade,
      for_grade: selectedClass ? Boolean(quizForm.forGrade) : Boolean(grade),
    };

    const classColumnMissing =
      (msg) =>
        msg?.includes("class_id") ||
        msg?.includes("for_grade") ||
        msg?.includes("schema cache");

    if (editingQuizId) {
      const { data, error } = await supabase
        .from("quizzes")
        .update(payload)
        .eq("id", editingQuizId)
        .select()
        .single();
      if (error) {
        if (error.code === "42501" || error.message?.includes("policy")) {
          setSaveError("Шалгалт засах эрх хүрэлцэхгүй. Багшаар нэвтэрсэн эсэхээ шалгана уу.");
        } else if (error.message?.includes("duration_minutes") || error.message?.includes("is_open")) {
          setSaveError("Шалгалтын хугацааны багана байхгүй. Supabase SQL Editor-т supabase-quiz-timing.sql-ийг Run хийнэ үү.");
        } else if (error.code === "PGRST204" || classColumnMissing(error.message)) {
          setSaveError("Шалгалтын ангийн багана байхгүй. Supabase SQL Editor-т supabase-quiz-class.sql-ийг Run хийнэ үү.");
        } else {
          setSaveError("Шалгалт шинэчлэхэд алдаа гарлаа.");
        }
        return false;
      }
      setQuizzes((prev) => prev.map((q) => (q.id === editingQuizId ? mapQuiz(data) : q)));
      resetQuizForm();
      return true;
    }

    const { data, error } = await supabase
      .from("quizzes")
      .insert({
        ...payload,
        is_open: false,
      })
      .select()
      .single();
    if (error) {
      if (error.message?.includes("duration_minutes") || error.message?.includes("is_open")) {
        setSaveError("Шалгалтын хугацааны багана байхгүй. Supabase SQL Editor-т supabase-quiz-timing.sql-ийг Run хийнэ үү.");
      } else if (error.code === "PGRST204" || classColumnMissing(error.message)) {
        setSaveError("Шалгалтын ангийн багана байхгүй. Supabase SQL Editor-т supabase-quiz-class.sql-ийг Run хийнэ үү.");
      } else {
        setSaveError("Шалгалт хадгалахад алдаа гарлаа.");
      }
      return false;
    }
    setQuizzes((prev) => [mapQuiz(data), ...prev]);
    resetQuizForm();
    return true;
  }

  async function deleteQuiz(id) {
    const prev = quizzes;
    setQuizzes(quizzes.filter((q) => q.id !== id));
    if (editingQuizId === id) resetQuizForm();
    const { error } = await supabase.from("quizzes").delete().eq("id", id);
    if (error) {
      setSaveError("Шалгалт устгахад алдаа гарлаа.");
      setQuizzes(prev);
    }
  }

  async function setQuizOpen(id, isOpen) {
    const prev = quizzes;
    setQuizzes((list) => list.map((q) => (q.id === id ? { ...q, isOpen } : q)));
    const { data, error } = await supabase
      .from("quizzes")
      .update({ is_open: isOpen })
      .eq("id", id)
      .select()
      .single();
    if (error) {
      setQuizzes(prev);
      if (error.message?.includes("is_open") || error.code === "PGRST204") {
        setSaveError("Шалгалт нээх багана байхгүй. Supabase SQL Editor-т supabase-quiz-timing.sql-ийг Run хийнэ үү.");
      } else if (error.code === "42501" || error.message?.includes("policy")) {
        setSaveError("Шалгалт нээх эрх хүрэлцэхгүй. supabase-quiz-timing.sql-ийг Run хийнэ үү.");
      } else {
        setSaveError("Шалгалтын төлөв шинэчлэхэд алдаа гарлаа.");
      }
      return;
    }
    setQuizzes((list) => list.map((q) => (q.id === id ? mapQuiz(data) : q)));
  }

  async function startStudentQuiz(quiz) {
    if (!quiz?.id) return;
    if (quiz.isPaper) return;
    let isOpen = Boolean(quiz.isOpen);
    if (supabase) {
      const { data } = await supabase.from("quizzes").select("is_open").eq("id", quiz.id).maybeSingle();
      if (data) {
        isOpen = Boolean(data.is_open);
        setQuizzes((list) => list.map((q) => (q.id === quiz.id ? { ...q, isOpen } : q)));
      }
    }
    if (!isOpen) return;

    const inProgress = hasInProgressQuiz(quiz.id, studentSession?.username);
    let takenCount = studentAttemptsForQuiz(attempts, quiz, studentSession, studentName).length;
    let grant = pendingRetakeGrant(retakeGrants, quiz.id, studentSession?.id);
    if (supabase) {
      const names = [...new Set([...studentIdentityNames(studentSession), studentName].filter(Boolean))];
      if (names.length) {
        const { data: attRows } = await supabase
          .from("attempts")
          .select("id, student_name, quiz_id")
          .eq("quiz_id", quiz.id)
          .in("student_name", names);
        if (attRows) takenCount = attRows.length;
      }
      if (studentSession?.id && takenCount > 0 && !inProgress && !grant) {
        const { data: grantRow } = await supabase
          .from("quiz_retake_grants")
          .select("*")
          .eq("quiz_id", quiz.id)
          .eq("student_id", studentSession.id)
          .is("consumed_at", null)
          .maybeSingle();
        if (grantRow) {
          grant = mapRetakeGrant(grantRow);
          setRetakeGrants((prev) => (prev.some((g) => g.id === grant.id) ? prev : [grant, ...prev]));
        }
      }
    }
    if (takenCount > 0 && !inProgress && !grant) {
      setSaveError("Энэ шалгалтыг аль хэдийн өгсөн байна. Дахин өгөхийн тулд багшаасаа зөвшөөрөл авна уу.");
      return;
    }
    setSaveError("");
    setActiveQuiz(loadOrCreateStudentQuiz({ ...quiz, isOpen: true }, studentSession?.username));
    setQuizAnswers({});
    setStudentTab("quiz");
  }

  async function grantQuizRetake(quizId, studentId) {
    if (!quizId || !studentId || !supabase) return;
    const { data, error } = await supabase
      .from("quiz_retake_grants")
      .insert({ quiz_id: quizId, student_id: studentId })
      .select()
      .single();
    if (error) {
      if (error.code === "23505") {
        const { data: existing } = await supabase
          .from("quiz_retake_grants")
          .select("*")
          .eq("quiz_id", quizId)
          .eq("student_id", studentId)
          .is("consumed_at", null)
          .maybeSingle();
        if (existing) {
          const mapped = mapRetakeGrant(existing);
          setRetakeGrants((prev) => (prev.some((g) => g.id === mapped.id) ? prev : [mapped, ...prev]));
        }
        return;
      }
      if (retakeSqlMissing(error)) {
        setSaveError("Дахин өгөх хүснэгт байхгүй. Supabase SQL Editor-т supabase-quiz-retake.sql-ийг Run хийнэ үү.");
      } else {
        setSaveError("Дахин өгөх зөвшөөрөл олгоход алдаа гарлаа.");
      }
      return;
    }
    setRetakeGrants((prev) => [mapRetakeGrant(data), ...prev.filter((g) => g.id !== data.id)]);
  }

  async function savePaperExam({ quizId, classId, title, subject, taskPoints, studentScores }) {
    if (!supabase) return { ok: false, error: "Supabase холболт алга." };
    const cls = classes.find((c) => c.id === classId);
    if (!cls) return { ok: false, error: "Анги олдсонгүй." };
    const cleanTitle = String(title || "").trim();
    const cleanSubject = String(subject || "").trim();
    if (!cleanTitle) return { ok: false, error: "Шалгалтын нэр оруулна уу." };
    if (!cleanSubject) return { ok: false, error: "Судлагдахуун сонгоно уу." };
    const questions = paperExamQuestions(taskPoints);
    if (!questions.length) return { ok: false, error: "Даалгаврын тоо оруулна уу." };
    const points = questions.map((q) => q.points);
    const total = roundScoreValue(points.reduce((sum, p) => sum + p, 0));
    const quizPayload = {
      title: cleanTitle,
      subject: cleanSubject,
      questions,
      duration_minutes: 1,
      is_open: false,
      class_id: cls.id,
      grade: cls.grade,
      for_grade: false,
      is_paper: true,
    };

    let quizRow = null;
    const writeQuiz = async (payload) => {
      if (quizId) {
        return supabase.from("quizzes").update(payload).eq("id", quizId).select().single();
      }
      return supabase.from("quizzes").insert(payload).select().single();
    };
    let { data: quizData, error: quizError } = await writeQuiz(quizPayload);
    if (quizError && paperExamSqlMissing(quizError)) {
      const { is_paper: _omitPaper, ...withoutPaper } = quizPayload;
      ({ data: quizData, error: quizError } = await writeQuiz(withoutPaper));
    }
    if (quizError) {
      if (quizError.code === "42501" || quizError.message?.includes("policy")) {
        return { ok: false, error: "Шалгалт хадгалах эрх хүрэлцэхгүй. Багшаар нэвтэрсэн эсэхээ шалгана уу." };
      }
      if (quizError.code === "PGRST204" || quizError.message?.includes("class_id") || quizError.message?.includes("for_grade")) {
        return { ok: false, error: "Шалгалтын ангийн багана байхгүй. Supabase SQL Editor-т supabase-quiz-class.sql-ийг Run хийнэ үү." };
      }
      return { ok: false, error: quizId ? "Цаасан шалгалт шинэчлэхэд алдаа гарлаа." : "Цаасан шалгалт хадгалахад алдаа гарлаа." };
    }
    quizRow = quizData;
    if (quizId) {
      setQuizzes((prev) => prev.map((q) => (q.id === quizId ? mapQuiz(quizData) : q)));
    } else {
      setQuizzes((prev) => [mapQuiz(quizData), ...prev]);
    }

    const classStudents = students.filter((s) => s.classId === cls.id);
    const existing = attempts.filter((a) => a.quizId === quizRow.id);
    const savedAttempts = [];
    const removedIds = new Set();

    for (const student of classStudents) {
      const raw = studentScores?.[student.id];
      const filled = Array.isArray(raw) && raw.some((v) => v !== "" && v != null);
      const prior = existing.find((a) => attemptMatchesStudent(a, student));
      if (!filled) {
        if (prior?.id) {
          const { error, count } = await supabase.from("attempts").delete({ count: "exact" }).eq("id", prior.id);
          if (error || count === 0) {
            if (error?.code === "42501" || /policy/i.test(error?.message || "") || count === 0) {
              return { ok: false, error: "Оноо засах эрх хүрэлцэхгүй. Supabase SQL Editor-т supabase-paper-exams.sql-ийг Run хийнэ үү." };
            }
            return { ok: false, error: "Хоосон оноог устгахад алдаа гарлаа." };
          }
          removedIds.add(prior.id);
        }
        continue;
      }
      const earned = points.map((max, i) => clampPaperScore(raw[i], max) ?? 0);
      const score = roundScoreValue(earned.reduce((sum, v) => sum + v, 0));
      const details = points.map((max, i) => ({
        text: `Даалгавар ${i + 1}`,
        imageUrl: "",
        points: max,
        earned: earned[i],
        isCorrect: earned[i] >= max && max > 0,
        unanswered: false,
        originalIndex: i,
        chosenLabel: "",
        chosenText: String(earned[i]),
        chosenImageUrl: "",
        correctLabel: "",
        correctText: String(max),
        correctImageUrl: "",
      }));
      const payload = {
        student_name: student.name,
        quiz_id: quizRow.id,
        quiz_title: cleanTitle,
        subject: cleanSubject,
        score,
        total,
        details,
      };
      if (prior?.id) {
        let { data, error } = await supabase.from("attempts").update(payload).eq("id", prior.id).select().single();
        if (error && (error.code === "PGRST204" || /details|schema cache/i.test(error.message || ""))) {
          const { details: _omit, ...withoutDetails } = payload;
          ({ data, error } = await supabase.from("attempts").update(withoutDetails).eq("id", prior.id).select().single());
        }
        if (error) {
          let inserted = await supabase.from("attempts").insert(payload).select().single();
          if (inserted.error && (inserted.error.code === "PGRST204" || /details|schema cache/i.test(inserted.error.message || ""))) {
            const { details: _omit, ...withoutDetails } = payload;
            inserted = await supabase.from("attempts").insert(withoutDetails).select().single();
          }
          if (inserted.error) {
            if (paperDecimalSqlMissing(inserted.error)) {
              return { ok: false, error: "Бутархай оноо хадгалахын тулд Supabase SQL Editor-т supabase-paper-decimal-scores.sql-ийг Run хийнэ үү." };
            }
            return { ok: false, error: `${studentDisplayName(student)}-ийн оноог хадгалахад алдаа гарлаа.` };
          }
          if (roundScoreValue(inserted.data.score) !== score || roundScoreValue(inserted.data.total) !== total) {
            return { ok: false, error: "Бутархай оноо хадгалахын тулд Supabase SQL Editor-т supabase-paper-decimal-scores.sql-ийг Run хийнэ үү." };
          }
          savedAttempts.push(mapAttempt(inserted.data));
        } else {
          if (roundScoreValue(data.score) !== score || roundScoreValue(data.total) !== total) {
            return { ok: false, error: "Бутархай оноо хадгалахын тулд Supabase SQL Editor-т supabase-paper-decimal-scores.sql-ийг Run хийнэ үү." };
          }
          savedAttempts.push(mapAttempt(data));
        }
      } else {
        let { data, error } = await supabase.from("attempts").insert(payload).select().single();
        if (error && (error.code === "PGRST204" || /details|schema cache/i.test(error.message || ""))) {
          const { details: _omit, ...withoutDetails } = payload;
          ({ data, error } = await supabase.from("attempts").insert(withoutDetails).select().single());
        }
        if (error) {
          if (paperDecimalSqlMissing(error)) {
            return { ok: false, error: "Бутархай оноо хадгалахын тулд Supabase SQL Editor-т supabase-paper-decimal-scores.sql-ийг Run хийнэ үү." };
          }
          return { ok: false, error: `${studentDisplayName(student)}-ийн оноог хадгалахад алдаа гарлаа.` };
        }
        if (roundScoreValue(data.score) !== score || roundScoreValue(data.total) !== total) {
          return { ok: false, error: "Бутархай оноо хадгалахын тулд Supabase SQL Editor-т supabase-paper-decimal-scores.sql-ийг Run хийнэ үү." };
        }
        savedAttempts.push(mapAttempt(data));
      }
    }

    setAttempts((prev) => {
      const keep = prev.filter((a) => a.quizId !== quizRow.id && !removedIds.has(a.id));
      return [...savedAttempts, ...keep];
    });
    return { ok: true, quizId: quizRow.id };
  }

  async function deletePaperExam(quizId) {
    if (!quizId || !supabase) return false;
    const { error: attemptError, count } = await supabase.from("attempts").delete({ count: "exact" }).eq("quiz_id", quizId);
    if (attemptError || (count === 0 && attempts.some((a) => a.quizId === quizId))) {
      if (attemptError?.code === "42501" || /policy/i.test(attemptError?.message || "") || count === 0) {
        setSaveError("Цаасан шалгалт устгах эрх хүрэлцэхгүй. Supabase SQL Editor-т supabase-paper-exams.sql-ийг Run хийнэ үү.");
      } else {
        setSaveError("Цаасан шалгалтын оноог устгахад алдаа гарлаа.");
      }
      return false;
    }
    setAttempts((prev) => prev.filter((a) => a.quizId !== quizId));
    await deleteQuiz(quizId);
    return true;
  }

  async function addClass() {
    if (!teacherUser?.id) {
      setSaveError("Анги үүсгэхийн тулд багшаар нэвтэрнэ үү.");
      return;
    }
    const name = `${classForm.grade}${classForm.section}`;
    const payload = {
      name,
      grade: classForm.grade,
      section: classForm.section,
      join_code: makeJoinCode(),
      teacher_id: teacherUser.id,
    };
    const { data, error } = await supabase.from("classes").insert(payload).select().single();
    if (error) {
      if (error.code === "42P01" || error.message?.includes("does not exist")) {
        setSaveError("Анги хүснэгт байхгүй байна. Supabase SQL Editor-т supabase-classes.sql-ийг Run хийнэ үү.");
      } else if (error.code === "42501" || error.message?.includes("policy")) {
        setSaveError("Эрх хүрэлцэхгүй байна. Багшаар нэвтэрсэн эсэхээ шалгана уу.");
      } else if (error.code === "23505") {
        // join_code давхцвал дахин оролдоно
        const retry = { ...payload, join_code: makeJoinCode() };
        const { data: data2, error: err2 } = await supabase.from("classes").insert(retry).select().single();
        if (err2) {
          setSaveError("Анги хадгалахад алдаа гарлаа.");
          return;
        }
        setClasses((prev) => [mapClass(data2), ...prev]);
        setClassForm({ grade: 7, section: "А" });
        return;
      } else {
        setSaveError("Анги хадгалахад алдаа гарлаа.");
      }
      return;
    }
    setClasses((prev) => [mapClass(data), ...prev]);
    setClassForm({ grade: 7, section: "А" });
  }

  async function deleteClass(id) {
    const prevClasses = classes;
    const prevStudents = students;
    setClasses(classes.filter((c) => c.id !== id));
    setStudents(students.filter((s) => s.classId !== id));
    if (activeClassId === id) setActiveClassId(null);
    const { error } = await supabase.from("classes").delete().eq("id", id);
    if (error) {
      setSaveError("Анги устгахад алдаа гарлаа.");
      setClasses(prevClasses);
      setStudents(prevStudents);
    }
  }

  async function addStudent(classId, lastName, firstName, studentNo, usernamePool) {
    const ln = lastName.trim();
    const fn = firstName.trim();
    if (!classId || !ln || !fn) return { ok: false };
    const cls = classes.find((c) => c.id === classId);
    const pool = usernamePool || students.map((s) => s.username).filter(Boolean);
    const username = makeUsername(ln, fn, pool, { studentNo, className: cls?.name });
    const payload = {
      class_id: classId,
      last_name: ln,
      first_name: fn,
      name: fullStudentName(ln, fn),
      username,
      student_no: studentNo ?? null,
    };
    const res = await insertStudentFlexible(supabase, payload, pool, { className: cls?.name });
    if (res.skipped) return { ok: false, duplicate: true };
    if (res.error) {
      if (studentTableMissing(res.error)) {
        setSaveError("Сурагчдын хүснэгт байхгүй байна. Supabase SQL Editor-т supabase-students.sql (эсвэл supabase-students-v2.sql)-ийг Run хийнэ үү.");
      } else if (res.cacheStale) {
        setSaveError("API schema cache хуучирсан байна. SQL Editor-т notify pgrst, 'reload schema'; гэж Run хийнэ үү.");
      } else if (studentColumnsMissing(res.error)) {
        setSaveError(studentSchemaHelp());
      } else if (res.error.code === "42501" || res.error.message?.includes("policy")) {
        setSaveError("Эрх хүрэлцэхгүй байна. Багшаар нэвтэрсэн эсэхээ шалгана уу.");
      } else {
        setSaveError("Сурагч хадгалахад алдаа гарлаа.");
      }
      return { ok: false };
    }
    setStudents((prev) => sortStudents([...prev, mapStudent(res.data)]));
    return { ok: true, username: res.data?.username || username };
  }

  async function addStudentManual() {
    if (!activeClassId || !studentLastNameInput.trim() || !studentFirstNameInput.trim()) return;
    const existing = students.filter((s) => s.classId === activeClassId);
    const nextNo = existing.length ? Math.max(...existing.map((s) => s.studentNo || 0)) + 1 : 1;
    const res = await addStudent(activeClassId, studentLastNameInput, studentFirstNameInput, nextNo);
    if (res.ok) {
      setStudentLastNameInput("");
      setStudentFirstNameInput("");
      setStudentImportMsg(res.username ? `Нэвтрэх нэр: ${res.username}` : "");
    } else if (res.duplicate) {
      setStudentImportMsg("Энэ овог, нэртэй сурагч аль хэдийн бүртгэлтэй байна.");
    }
  }

  async function importStudentsFromExcel(file, classId) {
    if (!file || !classId) return;
    setStudentImportLoading(true);
    setStudentImportMsg("");
    setSaveError("");
    try {
      const parsed = await readStudentsFromExcelFile(file);
      if (!parsed.length) {
        setStudentImportMsg("Excel-ээс овог/нэр олдсонгүй. «Овог», «Нэр» багана байгаа эсэхээ шалгана уу.");
        setStudentImportLoading(false);
        return;
      }
      const existingKeys = new Set(
        students
          .filter((s) => s.classId === classId)
          .map((s) => `${(s.lastName || "").toLowerCase()}|${(s.firstName || "").toLowerCase()}`)
      );
      const toInsert = parsed.filter((p) => !existingKeys.has(`${p.lastName.toLowerCase()}|${p.firstName.toLowerCase()}`));
      const skipped = parsed.length - toInsert.length;
      if (!toInsert.length) {
        setStudentImportMsg(`Бүх ${parsed.length} сурагч аль хэдийн бүртгэлтэй байна.`);
        setStudentImportLoading(false);
        return;
      }
      const className = classes.find((c) => c.id === classId)?.name || "";
      const usernamePool = students.map((s) => s.username).filter(Boolean);
      const rows = toInsert.map((p) => {
        const username = makeUsername(p.lastName, p.firstName, usernamePool, {
          studentNo: p.studentNo,
          className,
        });
        usernamePool.push(username);
        return {
          class_id: classId,
          last_name: p.lastName,
          first_name: p.firstName,
          name: fullStudentName(p.lastName, p.firstName),
          username,
          student_no: p.studentNo,
        };
      });

      let inserted = [];
      let extraSkipped = 0;
      const { data, error } = await supabase.from("students").insert(rows).select();
      if (!error) {
        inserted = data || [];
      } else if (studentTableMissing(error)) {
        setSaveError("Сурагчдын хүснэгт байхгүй байна. Supabase SQL Editor-т supabase-students.sql-ийг Run хийнэ үү.");
        setStudentImportLoading(false);
        return;
      } else if (error.code === "42501" || error.message?.includes("policy")) {
        setSaveError("Эрх хүрэлцэхгүй байна. Багшаар нэвтэрсэн эсэхээ шалгана уу.");
        setStudentImportLoading(false);
        return;
      } else {
        for (const row of rows) {
          const res = await insertStudentFlexible(supabase, row, usernamePool, { className });
          if (res.data?.username) usernamePool.push(res.data.username);
          if (res.skipped) {
            extraSkipped += 1;
            continue;
          }
          if (res.error) {
            if (res.cacheStale) {
              setSaveError("API schema cache хуучирсан байна. SQL Editor-т notify pgrst, 'reload schema'; гэж Run хийнэ үү.");
            } else if (studentColumnsMissing(res.error)) {
              setSaveError(studentSchemaHelp());
            } else {
              setSaveError("Excel-ээс сурагч оруулахад алдаа гарлаа.");
            }
            setStudentImportLoading(false);
            return;
          }
          if (res.data) inserted.push(res.data);
        }
      }

      const mapped = inserted.map(mapStudent);
      const combined = sortStudents([
        ...students.filter((s) => !mapped.some((m) => m.id === s.id)),
        ...mapped,
      ]);
      if (mapped.length) setStudents(combined);
      const rebuilt = mapped.length ? await rebuildClassUsernames(classId, combined) : { ok: true, updated: 0 };
      const totalSkipped = skipped + extraSkipped;
      if (!mapped.length) {
        setStudentImportMsg(
          totalSkipped > 0
            ? `Шинэ сурагч нэмэгдсэнгүй. ${totalSkipped} сурагч аль хэдийн бүртгэлтэй байна.`
            : "Excel-ээс сурагч оруулахад алдаа гарлаа."
        );
      } else {
        setStudentImportMsg(
          `${mapped.length} сурагч нэмэгдлээ. Нэвтрэх нэр: анги-дугаар (жишээ: ${slugifyMn(classes.find((c) => c.id === classId)?.name || "7a")}-12).` +
            (totalSkipped > 0 ? ` ${totalSkipped} давхардсаныг алгаслаа.` : "") +
            (rebuilt.updated ? ` ${rebuilt.updated} нэвтрэх нэр шинэчлэгдлээ.` : "")
        );
      }
    } catch {
      setStudentImportMsg("Excel файл уншихад алдаа гарлаа. .xlsx эсвэл .xls формат ашиглана уу.");
    }
    setStudentImportLoading(false);
  }

  async function rebuildClassUsernames(classId, listOverride) {
    const cls = classes.find((c) => c.id === classId);
    if (!cls || !supabase) return { ok: false, updated: 0 };
    const source = listOverride || students;
    const classList = sortStudents(source.filter((s) => s.classId === classId));
    const pool = source.filter((s) => s.classId !== classId).map((s) => s.username).filter(Boolean);
    const updates = [];
    for (const s of classList) {
      const username = makeUsername(s.lastName, s.firstName, pool, {
        studentNo: s.studentNo,
        className: cls.name,
      });
      pool.push(username);
      if (username && username !== s.username) updates.push({ id: s.id, username });
    }
    for (const u of updates) {
      const { error } = await supabase.from("students").update({ username: u.username }).eq("id", u.id);
      if (error) {
        if (error.code === "42501" || /policy/i.test(error.message || "")) {
          setSaveError("Нэвтрэх нэр шинэчлэх эрх байхгүй. Supabase SQL Editor-т supabase-students-v2.sql-ийг Run хийнэ үү.");
        } else {
          setSaveError("Нэвтрэх нэр шинэчлэхэд алдаа гарлаа.");
        }
        return { ok: false, updated: 0 };
      }
    }
    if (updates.length) {
      const map = new Map(updates.map((u) => [u.id, u.username]));
      setStudents((prev) => prev.map((s) => (map.has(s.id) ? { ...s, username: map.get(s.id) } : s)));
    }
    return { ok: true, updated: updates.length };
  }

  async function deleteStudent(id) {
    const prev = students;
    setStudents(students.filter((s) => s.id !== id));
    const { error } = await supabase.from("students").delete().eq("id", id);
    if (error) {
      setSaveError("Сурагч устгахад алдаа гарлаа.");
      setStudents(prev);
    }
  }

  const submittingQuizRef = useRef(false);

  async function submitQuiz(opts = {}) {
    if (!activeQuiz || submittingQuizRef.current) return;
    if (studentSession && !quizVisibleToStudent(activeQuiz, studentSession)) return;
    const force = opts.force === true;
    const sourceQuiz = quizzes.find((q) => q.id === activeQuiz.id);
    const questions = attachOriginalOrder(
      (activeQuiz.questions || []).map(normalizeQuestion),
      sourceQuiz?.questions || activeQuiz.questions
    );
    if (!force && !questions.every((q, i) => isQuestionAnswered(q, quizAnswers[i]))) return;

    submittingQuizRef.current = true;
    const priorAttempts = studentAttemptsForQuiz(attempts, activeQuiz, studentSession, studentName);
    const isRetake = priorAttempts.length > 0;
    let score = 0;
    questions.forEach((q, i) => {
      if (isQuestionCorrect(q, quizAnswers[i])) score += questionPoints(q);
    });
    const total = quizTotalPoints(questions);
    const details = buildAttemptDetails(questions, quizAnswers);
    const payload = {
      student_name: studentSession?.name || studentName,
      quiz_id: activeQuiz.id,
      quiz_title: activeQuiz.title,
      subject: activeQuiz.subject,
      score,
      total,
      details,
    };
    try {
      let { data, error } = await supabase.from("attempts").insert(payload).select().single();
      if (error && (error.code === "PGRST204" || /details|schema cache/i.test(error.message || ""))) {
        const { details: _omit, ...withoutDetails } = payload;
        ({ data, error } = await supabase.from("attempts").insert(withoutDetails).select().single());
      }
      if (error) {
        setSaveError("Үр дүн хадгалахад алдаа гарлаа.");
      } else {
        setAttempts((prev) => [mapAttempt(data), ...prev]);
        if (isRetake && studentSession?.id) {
          const { error: consumeError } = await supabase.rpc("consume_quiz_retake_grant", {
            p_quiz_id: activeQuiz.id,
            p_student_id: studentSession.id,
          });
          if (consumeError) {
            if (retakeSqlMissing(consumeError)) {
              setSaveError("Үр дүн хадгалагдсан. Дахин өгөх функцийг идэвхжүүлэхийн тулд supabase-quiz-retake.sql-ийг Run хийнэ үү.");
            }
          } else {
            setRetakeGrants((prev) =>
              prev.map((g) =>
                g.quizId === activeQuiz.id && g.studentId === studentSession.id && !g.consumedAt
                  ? { ...g, consumedAt: Date.now() }
                  : g
              )
            );
          }
        }
      }
      try {
        sessionStorage.removeItem(quizDeadlineKey(activeQuiz.id, studentSession?.username));
        sessionStorage.removeItem(quizShuffleKey(activeQuiz.id, studentSession?.username));
      } catch {
        // ignore
      }
      setQuizResult({ score, total, timedOut: force && !opts.closed, closed: opts.closed === true });
      setStudentTab("quiz-result");
    } finally {
      submittingQuizRef.current = false;
    }
  }

  async function studentLogin(e) {
    e?.preventDefault();
    const username = nameInput.trim();
    if (!username || !supabase) return;
    setStudentLoginLoading(true);
    setStudentLoginError("");
    try {
      const { data, error } = await supabase.rpc("request_student_login", {
        p_username: username,
      });
      if (error) {
        setStudentLoginError(
          loginRequestMissing(error)
            ? "Нэвтрэх зөвшөөрлийн хүснэгт байхгүй. Supabase SQL Editor-т supabase-student-login-approval.sql-ийг Run хийнэ үү."
            : "Нэвтрэхэд алдаа гарлаа. Дахин оролдоно уу."
        );
        setStudentLoginLoading(false);
        return;
      }
      const payload = data && typeof data === "object" ? data : null;
      if (!payload?.ok) {
        setStudentLoginError(
          payload?.error === "no_class"
            ? "Энэ сурагч ангид холбогдоогүй байна."
            : payload?.error === "ambiguous"
              ? "Энэ нэвтрэх нэр давхардсан байна. Багшаасаа шинэ нэвтрэх нэр (жишээ: 7a-12) авна уу."
              : "Ийм нэвтрэх нэр бүртгэлгүй байна. Багшаасаа нэвтрэх нэрээ авна уу."
        );
        setStudentLoginLoading(false);
        return;
      }
      const pending = {
        id: payload.request_id,
        status: "pending",
        studentName: payload.student_name || "",
        className: payload.class_name || "",
        username: payload.username || username,
      };
      try {
        sessionStorage.setItem(LOGIN_REQUEST_KEY, JSON.stringify(pending));
      } catch {
        // ignore
      }
      setStudentLoginRequest(pending);
    } catch {
      setStudentLoginError("Нэвтрэхэд алдаа гарлаа. Дахин оролдоно уу.");
    }
    setStudentLoginLoading(false);
  }

  async function cancelStudentLoginWait() {
    const id = studentLoginRequest?.id;
    if (supabase && id) {
      await supabase.rpc("cancel_student_login_request", { p_request_id: id });
    }
    try {
      sessionStorage.removeItem(LOGIN_REQUEST_KEY);
    } catch {
      // ignore
    }
    setStudentLoginRequest(null);
    setStudentLoginError("");
    setShowNamePrompt(false);
    setNameInput("");
  }

  async function decideLoginRequest(id, approved) {
    if (!supabase || !id) return;
    setLoginDecideBusy(id);
    const { error } = await supabase.rpc("decide_student_login", {
      p_request_id: id,
      p_approved: approved,
    });
    setLoginDecideBusy(null);
    if (error) {
      setSaveError(
        loginRequestMissing(error)
          ? "Нэвтрэх зөвшөөрлийн хүснэгт байхгүй. Supabase SQL Editor-т supabase-student-login-approval.sql-ийг Run хийнэ үү."
          : "Хүсэлт шийдэхэд алдаа гарлаа."
      );
      return;
    }
    setLoginRequests((list) => list.filter((r) => r.id !== id));
    loadLoginRequests();
  }

  async function exitToRoleSelect() {
    if (role === "teacher" && supabase) {
      await supabase.auth.signOut();
      setTeacherUser(null);
    }
    if (studentLoginRequest?.id && supabase) {
      await supabase.rpc("cancel_student_login_request", { p_request_id: studentLoginRequest.id });
    }
    try {
      sessionStorage.removeItem(LOGIN_REQUEST_KEY);
    } catch {
      // ignore
    }
    setStudentLoginRequest(null);
    setRole(null);
    setQuizEditorOpen(false);
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch {
      // ignore
    }
    setShowTeacherLogin(false);
    setShowNamePrompt(false);
    setTeacherLoginError("");
    setTeacherEmail("");
    setTeacherPassword("");
    setStudentLoginError("");
    setStudentSession(null);
    setStudentName("");
    setNameInput("");
    setTeacherTab("home");
    setStudentTab("home");
    setQuizEditorOpen(false);
    setActiveLesson(null);
    setActiveQuiz(null);
    setQuizAnswers({});
    setQuizResult(null);
    setActiveClassId(null);
    setStudentLastNameInput("");
    setStudentFirstNameInput("");
    setStudentImportMsg("");
  }

  const myAttempts = attempts
    .filter((a) => a.studentName === studentName || (studentSession?.username && a.studentName === studentSession.username))
    .sort((a, b) => b.date - a.date);
  const allAttemptsSorted = [...attempts].sort((a, b) => b.date - a.date);
  const typingCourse = mergeTypingLessons(typingOverrides);

  useEffect(() => {
    if (!supabase || role !== "student") return undefined;
    let stop = false;
    const tick = async () => {
      const { data, error } = await supabase.from("typing_drills").select("prompt").eq("id", TYPING_KEYBOARD_ID).maybeSingle();
      if (stop || error) return;
      setShowTypingKeyboard(typingKeyboardVisible(data));
    };
    tick();
    const id = setInterval(tick, 2000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [role]);

  async function setTypingKeyboardVisible(show) {
    const next = Boolean(show);
    const prev = showTypingKeyboard;
    setShowTypingKeyboard(next);
    if (!supabase) return false;
    const { error } = await supabase.from("typing_drills").upsert({
      id: TYPING_KEYBOARD_ID,
      title: "Гарын зураг",
      focus: "",
      tip: "",
      prompt: next ? "show" : "hide",
      goal_wpm: 12,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      setShowTypingKeyboard(prev);
      if (typingTableMissingError(error)) setTypingTableMissing(true);
      setTypingEditError(typingTableMissingError(error)
        ? "Гарын зураг хадгалахын тулд Supabase SQL Editor-т supabase-typing-drills.sql-ийг Run хийнэ үү."
        : "Гарын зургийн тохиргоо хадгалагдсангүй.");
      return false;
    }
    setTypingTableMissing(false);
    setTypingEditError("");
    return true;
  }

  async function saveTypingDrill(draft) {
    if (!supabase) return;
    const title = String(draft.title || "").trim();
    const prompt = String(draft.prompt || "").trim();
    if (!title || !prompt) return;
    setTypingSavingId(draft.id);
    setTypingEditError("");
    const row = {
      id: draft.id,
      title,
      focus: String(draft.focus || "").trim(),
      tip: String(draft.tip || "").trim(),
      prompt,
      goal_wpm: Math.min(120, Math.max(1, Number(draft.goalWpm) || 12)),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("typing_drills").upsert(row);
    setTypingSavingId(null);
    if (error) {
      if (typingTableMissingError(error)) setTypingTableMissing(true);
      setTypingEditError(typingTableMissingError(error)
        ? "Хадгалах хүснэгт байхгүй. Supabase SQL Editor-т supabase-typing-drills.sql-ийг Run хийнэ үү."
        : "Дасгал хадгалахад алдаа гарлаа.");
      return;
    }
    setTypingTableMissing(false);
    setTypingOverrides((prev) => {
      const next = prev.filter((item) => item.id !== row.id);
      next.push(mapTypingDrill(row));
      return next;
    });
  }

  async function resetTypingDrill(id) {
    if (!supabase || !id) return;
    setTypingSavingId(id);
    setTypingEditError("");
    const { error } = await supabase.from("typing_drills").delete().eq("id", id);
    setTypingSavingId(null);
    if (error) {
      if (typingTableMissingError(error)) setTypingTableMissing(true);
      setTypingEditError("Анхны дасгал руу буцаахад алдаа гарлаа.");
      return;
    }
    setTypingOverrides((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="cn-app min-h-screen w-full" style={{ backgroundColor: "#F4F6FB" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
        .cn-app { font-family: 'Plus Jakarta Sans', sans-serif; color: #0F172A; background: #F4F6FB; }
        .cn-hand { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 700; letter-spacing: -0.035em; }
        .cn-paper {
          background:
            radial-gradient(900px 420px at 50% -80px, #E7EEFB 0%, transparent 70%),
            #F4F6FB;
        }
        .cn-card {
          background: #FFFFFF;
          border: 1px solid #E6EAF2;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 28px rgba(15, 23, 42, 0.04);
        }
        button.cn-card:hover { border-color: #C9D4EA; }
        .cn-btn-primary {
          background: #1D4ED8;
          color: #FFFFFF;
        }
        .cn-btn-primary:hover { background: #1E40AF; }
        .cn-btn-secondary {
          background: #FFFFFF;
          border: 1px solid #C9D4EA;
          color: #1D4ED8;
        }
        .cn-btn-secondary:hover { background: #EAF0FB; }
        .cn-tag {
          font-family: 'Inter', sans-serif;
          font-size: 0.7rem;
          font-weight: 600;
          color: #24478F;
          background: #E5EAF5;
          border-radius: 999px;
          padding: 2px 10px;
        }
        .cn-input, .cn-textarea, .cn-select {
          background: #FFFFFF;
          border: 1px solid #D5DCE8;
          border-radius: 10px;
        }
        .cn-input:focus, .cn-textarea:focus, .cn-select:focus {
          outline: none;
          border-color: #24478F;
        }
        .cn-rich { font-size: 0.875rem; line-height: 1.55; word-break: break-word; }
        .cn-rich p, .cn-rich div { margin: 0.15rem 0; }
        .cn-rich ul { list-style: disc; padding-left: 1.25rem; margin: 0.25rem 0; }
        .cn-rich ol { list-style: decimal; padding-left: 1.25rem; margin: 0.25rem 0; }
        .cn-rich li { margin: 0.1rem 0; }
        .cn-rich-editor {
          min-height: 7.5rem;
          max-height: 22rem;
          overflow-y: auto;
          padding: 0.55rem 0.75rem;
          background: #FFFFFF;
        }
        .cn-rich-editor:focus { outline: none; }
        .cn-rich-editor.compact {
          min-height: 4.25rem;
          max-height: 12rem;
        }
        .cn-rich-tool {
          width: 28px;
          height: 28px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          color: #334155;
        }
        .cn-rich-tool:hover { background: #EAF0FB; color: #1D4ED8; }
        .cn-rich-tool.active { background: #EAEFF8; color: #24478F; }
        .cn-rich-box:focus-within { border-color: #24478F; }
        .cn-formula { display: inline-block; max-width: 100%; vertical-align: middle; padding: 0 2px; }
        .cn-formula[data-display="1"] { display: block; text-align: center; margin: 0.45rem 0; }
        .cn-formula .katex { font-size: 1.05em; }
        .cn-rich sup, .cn-rich sub { font-size: 0.75em; }
        .cn-formula-panel {
          border-top: 1px solid #E6EAF2;
          background: #F8FAFC;
          padding: 10px;
        }
        .cn-formula-chip {
          border: 1px solid #D5DCE8;
          background: #FFFFFF;
          border-radius: 8px;
          padding: 2px 8px;
          font-size: 12px;
          color: #334155;
        }
        .cn-formula-chip:hover { border-color: #24478F; color: #24478F; }
        .cn-option {
          border: 1px solid #D5DCE8;
          background: #FFFFFF;
        }
        .cn-option.selected {
          border-color: #24478F;
          background: #EAEFF8;
        }
        .cn-stamp {
          border: 4px solid currentColor;
          border-radius: 9999px;
          transform: rotate(-7deg);
        }
        .cn-grade {
          border-collapse: separate;
          border-spacing: 0;
          font-size: 13px;
          width: 100%;
        }
        .cn-grade th, .cn-grade td {
          border-bottom: 1px solid #E6EAF2;
          padding: 10px 8px;
          white-space: nowrap;
        }
        .cn-grade thead tr:first-child th {
          background: #EAEFF8;
          color: #24478F;
          font-size: 11px;
          font-weight: 600;
        }
        .cn-grade thead tr:last-child th {
          background: #FFFFFF;
          color: #64748B;
          font-size: 11px;
          font-weight: 600;
          border-bottom: 1.5px solid #C9D4EA;
        }
        .cn-grade .cn-sticky-num {
          position: sticky;
          left: 0;
          z-index: 2;
          min-width: 44px;
        }
        .cn-grade .cn-sticky-name {
          position: sticky;
          left: 44px;
          z-index: 2;
          min-width: 168px;
          box-shadow: 6px 0 10px -8px rgba(36,71,143,0.22);
        }
        .cn-grade thead .cn-sticky-num,
        .cn-grade thead .cn-sticky-name {
          z-index: 4;
        }
        .cn-grade tbody tr td {
          background: #FFFFFF;
        }
        .cn-grade tbody tr:nth-child(even) td {
          background: #FFFFFF;
        }
        .cn-grade tbody tr:hover td,
        .cn-grade tbody tr.cn-grade-open td {
          background: #EAEFF8;
        }
        .cn-grade tfoot td {
          background: #EAEFF8;
          color: #24478F;
          font-weight: 600;
          border-bottom: 1px solid #C9D4EA;
        }
        .cn-grade tfoot tr:last-child td {
          border-bottom: none;
        }
        .cn-grade .cn-sep {
          border-left: 1.5px solid #C9D4EA;
        }
        .cn-grade .cn-score-input {
          width: 3.75rem;
          padding: 4px 2px;
          text-align: center;
          font-size: 13px;
        }
        .cn-qnum {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 1.5rem;
          height: 1.5rem;
          padding: 0 5px;
          border-radius: 999px;
          background: #E5EAF5;
          color: #24478F;
          font-size: 11px;
          font-weight: 700;
        }
        .cn-score {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 1.6rem;
          height: 1.45rem;
          padding: 0 6px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 600;
        }
        .cn-score-ok { background: #E4F0E9; color: #2F6F4E; }
        .cn-score-bad { background: #FBE7E4; color: #9A3324; }
        .cn-score-mid { background: #EAEFF8; color: #24478F; }
        .cn-level {
          display: inline-block;
          min-width: 2rem;
          padding: 2px 8px;
          border-radius: 999px;
          background: #E5EAF5;
          color: #24478F;
          font-size: 11px;
          font-weight: 700;
          text-align: center;
        }
      `}</style>

      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-screen gap-3">
          <Loader2 className="animate-spin" size={32} color="#24478F" />
          <p className="text-sm" style={{ color: "#64748B" }}>Дэвтэр нээгдэж байна...</p>
        </div>
      ) : role === null ? (
        <>
          {saveError && (
            <div className="fixed top-4 left-4 right-4 z-50 max-w-xl mx-auto text-sm px-3 py-2 rounded shadow" style={{ background: "#FBE7E4", color: "#9A3324" }}>
              {saveError}
            </div>
          )}
          <RoleSelect
            showNamePrompt={showNamePrompt}
            setShowNamePrompt={setShowNamePrompt}
            showTeacherLogin={showTeacherLogin}
            setShowTeacherLogin={setShowTeacherLogin}
            nameInput={nameInput}
            setNameInput={setNameInput}
            teacherEmail={teacherEmail}
            setTeacherEmail={setTeacherEmail}
            teacherPassword={teacherPassword}
            setTeacherPassword={setTeacherPassword}
            teacherLoginError={teacherLoginError}
            teacherLoginLoading={teacherLoginLoading}
            studentLoginError={studentLoginError}
            setStudentLoginError={setStudentLoginError}
            studentLoginLoading={studentLoginLoading}
            studentLoginRequest={studentLoginRequest}
            onCancelStudentWait={cancelStudentLoginWait}
            onTeacher={handleTeacherClick}
            onTeacherLogin={teacherLogin}
            onStudentLogin={studentLogin}
          />
        </>
      ) : (
        <div className="min-h-screen md:pl-72">
          {role === "teacher" ? (
            <TeacherSideNav
              tab={teacherTab}
              setTab={setTeacherTab}
              email={teacherUser?.email || ""}
              avatarUrl={teacherUser?.avatarUrl || ""}
              avatarBusy={avatarBusy}
              headerName={teacherUser?.headerName || ""}
              headerTitle={teacherUser?.headerTitle || ""}
              headerSubtitle={teacherUser?.headerSubtitle || ""}
              onOpenHeader={() => setTeacherTab("header")}
              onExit={exitToRoleSelect}
            />
          ) : (
            <StudentSideNav
              tab={studentTab}
              setTab={setStudentTab}
              name={studentName}
              username={studentSession?.username || ""}
              className={studentSession?.className || ""}
              grade={studentSession?.grade}
              locked={studentTab === "quiz"}
              battleAttention={battleAttention}
              onExit={exitToRoleSelect}
            />
          )}
          {role === "teacher" ? (
            <TeacherPageHeader
              tab={teacherTab}
              requests={loginRequests}
              students={students}
              classes={classes}
              busyId={loginDecideBusy}
              onApprove={(id) => decideLoginRequest(id, true)}
              onReject={(id) => decideLoginRequest(id, false)}
            />
          ) : (
            <StudentPageHeader tab={studentTab} />
          )}
          <div className="px-4 sm:px-8 py-6">
          {saveError && (
            <div className="mb-4 text-sm px-3 py-2 rounded flex items-center justify-between" style={{ background: "#FBE7E4", color: "#9A3324" }}>
              <span>{saveError}</span>
              <button onClick={loadAll} className="underline text-xs shrink-0 ml-3">Дахин ачаалах</button>
            </div>
          )}

          {role === "teacher" && (
            <>
              <LoginRequestBanner
                requests={loginRequests}
                students={students}
                classes={classes}
                busyId={loginDecideBusy}
                onApprove={(id) => decideLoginRequest(id, true)}
                onReject={(id) => decideLoginRequest(id, false)}
              />
              <TeacherView
              tab={teacherTab}
              setTab={setTeacherTab}
              lessons={lessons}
              subjects={subjects}
              addSubject={addSubject}
              deleteSubject={deleteSubject}
              quizzes={quizzes}
              attempts={allAttemptsSorted}
              retakeGrants={retakeGrants}
              grantQuizRetake={grantQuizRetake}
              savePaperExam={savePaperExam}
              deletePaperExam={deletePaperExam}
              classes={classes}
              lessonForm={lessonForm}
              setLessonForm={setLessonForm}
              addLesson={addLesson}
              lessonSaving={lessonSaving}
              deleteLesson={deleteLesson}
              quizForm={quizForm}
              setQuizForm={setQuizForm}
              updateQuestion={updateQuestion}
              updateQuestionType={updateQuestionType}
              toggleQuestionCorrect={toggleQuestionCorrect}
              updateOpenAnswer={updateOpenAnswer}
              addOpenAnswer={addOpenAnswer}
              removeOpenAnswer={removeOpenAnswer}
              updatePairSide={updatePairSide}
              addPair={addPair}
              removePair={removePair}
              updateOrderItem={updateOrderItem}
              addOrderItem={addOrderItem}
              removeOrderItem={removeOrderItem}
              updateOption={updateOption}
              updateOptionImage={updateOptionImage}
              uploadQuizImage={uploadQuizImage}
              addQuestionToForm={addQuestionToForm}
              removeQuestionFromForm={removeQuestionFromForm}
              saveQuiz={saveQuiz}
              editingQuizId={editingQuizId}
              startEditQuiz={startEditQuiz}
              resetQuizForm={resetQuizForm}
              quizEditorOpen={quizEditorOpen}
              setQuizEditorOpen={setQuizEditorOpen}
              deleteQuiz={deleteQuiz}
              setQuizOpen={setQuizOpen}
              quizFormValid={quizFormValid()}
              quizFormMissingHints={quizFormMissingHints()}
              classForm={classForm}
              setClassForm={setClassForm}
              addClass={addClass}
              deleteClass={deleteClass}
              students={students}
              activeClassId={activeClassId}
              setActiveClassId={setActiveClassId}
              studentLastNameInput={studentLastNameInput}
              setStudentLastNameInput={setStudentLastNameInput}
              studentFirstNameInput={studentFirstNameInput}
              setStudentFirstNameInput={setStudentFirstNameInput}
              addStudentManual={addStudentManual}
              importStudentsFromExcel={importStudentsFromExcel}
              rebuildClassUsernames={rebuildClassUsernames}
              deleteStudent={deleteStudent}
              studentImportMsg={studentImportMsg}
              setStudentImportMsg={setStudentImportMsg}
              studentImportLoading={studentImportLoading}
              teacherEmail={teacherUser?.email || ""}
              teacherAvatarUrl={teacherUser?.avatarUrl || ""}
              teacherHeaderName={teacherUser?.headerName || ""}
              teacherHeaderTitle={teacherUser?.headerTitle || ""}
              teacherHeaderSubtitle={teacherUser?.headerSubtitle || ""}
              avatarBusy={avatarBusy}
              headerSaving={headerSaving}
              onTeacherAvatar={changeTeacherAvatar}
              onSaveHeaderSettings={saveHeaderSettings}
              typingCourse={typingCourse}
              saveTypingDrill={saveTypingDrill}
              resetTypingDrill={resetTypingDrill}
              typingSavingId={typingSavingId}
              typingEditError={typingEditError}
              typingTableMissing={typingTableMissing}
              showTypingKeyboard={showTypingKeyboard}
              setTypingKeyboardVisible={setTypingKeyboardVisible}
              updateSubjectGrade={updateSubjectGrade}
              assignLessonSubject={assignLessonSubject}
              lessonGroups={lessonGroups}
              lessonGroupsMissing={lessonGroupsMissing}
              addLessonGroup={addLessonGroup}
              renameLessonGroup={renameLessonGroup}
              deleteLessonGroup={deleteLessonGroup}
              moveLessonToGroup={moveLessonToGroup}
            />
            </>
          )}

          {role === "student" && (
            <StudentBattleScreen studentId={studentSession?.id || ""} page={studentTab === "tulaan"} onActivity={markBattle} showKeyboard={showTypingKeyboard}>
            {studentTab === "tulaan" ? null : <StudentView
              tab={studentTab}
              setTab={setStudentTab}
              lessons={lessons}
              lessonGroups={lessonGroups}
              quizzes={quizzes}
              myAttempts={myAttempts}
              activeLesson={activeLesson}
              setActiveLesson={setActiveLesson}
              activeQuiz={activeQuiz}
              setActiveQuiz={setActiveQuiz}
              quizAnswers={quizAnswers}
              setQuizAnswers={setQuizAnswers}
              quizResult={quizResult}
              submitQuiz={submitQuiz}
              startStudentQuiz={startStudentQuiz}
              studentUsername={studentSession?.username || ""}
              studentSession={studentSession}
              retakeGrants={retakeGrants}
              typingCourse={typingCourse}
              showTypingKeyboard={showTypingKeyboard}
            />}
            </StudentBattleScreen>
          )}
          </div>
        </div>
      )}
    </div>
  );
}

function RoleSelect({
  showNamePrompt,
  setShowNamePrompt,
  showTeacherLogin,
  setShowTeacherLogin,
  nameInput,
  setNameInput,
  teacherEmail,
  setTeacherEmail,
  teacherPassword,
  setTeacherPassword,
  teacherLoginError,
  teacherLoginLoading,
  studentLoginError,
  setStudentLoginError,
  studentLoginLoading,
  studentLoginRequest,
  onCancelStudentWait,
  onTeacher,
  onTeacherLogin,
  onStudentLogin,
}) {
  return (
    <div className="cn-paper min-h-screen flex flex-col items-center justify-center px-4 py-16">
      <span
        role="img"
        aria-label="Ангийн Дэвтэр"
        className="w-16 h-16 mb-5 block"
        style={{
          backgroundColor: "#1D4ED8",
          WebkitMask: "url(/img/logo.png) center / contain no-repeat",
          mask: "url(/img/logo.png) center / contain no-repeat",
        }}
      />
      <h1 className="text-4xl font-bold tracking-tight mb-2" style={{ color: "#0F172A" }}>Ангийн Дэвтэр</h1>
      <p className="text-sm mb-10" style={{ color: "#64748B" }}>Хичээл заах, шалгалт авах онлайн дэвтэр</p>

      <div className="grid sm:grid-cols-2 gap-4 w-full max-w-3xl">
        <button
          onClick={onTeacher}
          className="cn-card rounded-2xl p-6 text-left transition-transform hover:-translate-y-0.5"
        >
          <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: "#EAF0FB", color: "#1D4ED8" }}>
            <GraduationCap size={22} />
          </span>
          <div className="text-xl font-semibold mt-4" style={{ color: "#0F172A" }}>Багш</div>
          <p className="text-sm mt-1 leading-relaxed" style={{ color: "#64748B" }}>
            Имэйл, нууц үгээр нэвтэрч анги үүсгэх, хичээл нэмэх, шалгалт үүсгэх
          </p>
        </button>

        <button
          onClick={() => {
            setShowTeacherLogin(false);
            setStudentLoginError("");
            setShowNamePrompt(true);
          }}
          className="cn-card rounded-2xl p-6 text-left transition-transform hover:-translate-y-0.5"
        >
          <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: "#EAF0FB", color: "#1D4ED8" }}>
            <Users size={22} />
          </span>
          <div className="text-xl font-semibold mt-4" style={{ color: "#0F172A" }}>Сурагч</div>
          <p className="text-sm mt-1 leading-relaxed" style={{ color: "#64748B" }}>
            Бүртгэлтэй нэвтрэх нэрээрээ орж, багш зөвшөөрсний дараа хичээл унших, шалгалт өгөх
          </p>
        </button>
      </div>

      {showTeacherLogin && (
        <form onSubmit={onTeacherLogin} className="cn-card rounded-xl p-5 mt-6 w-full max-w-sm">
          <div className="flex items-center gap-2 mb-4">
            <LogIn size={18} color="#24478F" />
            <span className="font-semibold text-sm" style={{ color: "#24478F" }}>Багшийн нэвтрэлт</span>
          </div>
          {teacherLoginError && (
            <p className="text-xs mb-3 px-2 py-1.5 rounded" style={{ background: "#FBE7E4", color: "#9A3324" }}>
              {teacherLoginError}
            </p>
          )}
          <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Имэйл</label>
          <input
            autoFocus
            type="email"
            required
            className="cn-input w-full px-3 py-2 text-sm mb-3"
            placeholder="bagsh@school.mn"
            value={teacherEmail}
            onChange={(e) => setTeacherEmail(e.target.value)}
          />
          <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Нууц үг</label>
          <input
            type="password"
            required
            className="cn-input w-full px-3 py-2 text-sm mb-4"
            placeholder="••••••••"
            value={teacherPassword}
            onChange={(e) => setTeacherPassword(e.target.value)}
          />
          <button
            type="submit"
            disabled={teacherLoginLoading || !teacherEmail.trim() || !teacherPassword}
            className="cn-btn-primary w-full rounded-md py-2 text-sm font-medium disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {teacherLoginLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            Нэвтрэх
          </button>
          <button
            type="button"
            onClick={() => setShowTeacherLogin(false)}
            className="w-full text-xs mt-3 underline"
            style={{ color: "#64748B" }}
          >
            Буцах
          </button>
        </form>
      )}

      {studentLoginRequest ? (
        <div className="cn-card rounded-xl p-5 mt-6 w-full max-w-sm text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Loader2 size={18} className="animate-spin" color="#24478F" />
            <span className="font-semibold text-sm" style={{ color: "#24478F" }}>Багшийн зөвшөөрөл</span>
          </div>
          {studentLoginError && (
            <p className="text-xs mb-3 px-2 py-1.5 rounded text-left" style={{ background: "#FBE7E4", color: "#9A3324" }}>
              {studentLoginError}
            </p>
          )}
          <p className="text-sm font-medium" style={{ color: "#0F172A" }}>
            {studentLoginRequest.studentName || studentLoginRequest.username}
          </p>
          <p className="text-xs mt-1" style={{ color: "#64748B" }}>
            {studentLoginRequest.className ? `${studentLoginRequest.className} анги · ` : ""}
            @{studentLoginRequest.username}
          </p>
          <p className="text-xs mt-3" style={{ color: "#64748B" }}>
            Багш зөвшөөрсний дараа автоматаар нэвтэрнэ. Энэ хуудсыг бүү хаагаарай.
          </p>
          <button
            type="button"
            onClick={onCancelStudentWait}
            className="w-full text-xs mt-4 underline"
            style={{ color: "#64748B" }}
          >
            Цуцлах
          </button>
        </div>
      ) : showNamePrompt ? (
        <form onSubmit={onStudentLogin} className="cn-card rounded-xl p-5 mt-6 w-full max-w-sm">
          <div className="flex items-center gap-2 mb-4">
            <LogIn size={18} color="#24478F" />
            <span className="font-semibold text-sm" style={{ color: "#24478F" }}>Сурагчийн нэвтрэлт</span>
          </div>
          {studentLoginError && (
            <p className="text-xs mb-3 px-2 py-1.5 rounded" style={{ background: "#FBE7E4", color: "#9A3324" }}>
              {studentLoginError}
            </p>
          )}
          <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>
            Нэвтрэх нэр
          </label>
          <input
            autoFocus
            className="cn-input w-full px-3 py-2 text-sm mb-2"
            placeholder="Жишээ: 7a-12"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <p className="text-xs mb-4" style={{ color: "#64748B" }}>
            Багшийн өгсөн нэвтрэх нэрийг бичнэ (анги-дугаар, жишээ: 7a-12).
          </p>
          <button
            type="submit"
            disabled={studentLoginLoading || !nameInput.trim()}
            className="cn-btn-primary w-full rounded-md py-2 text-sm font-medium disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {studentLoginLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            Хүсэлт илгээх
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNamePrompt(false);
              setStudentLoginError("");
              setNameInput("");
            }}
            className="w-full text-xs mt-3 underline"
            style={{ color: "#64748B" }}
          >
            Буцах
          </button>
        </form>
      ) : null}
    </div>
  );
}

function LoginRequestBanner({ requests, students = [], classes = [], busyId, onApprove, onReject }) {
  if (!requests?.length) return null;
  return (
    <div className="cn-card rounded-xl p-4 mb-5">
      <div className="flex items-center gap-2 mb-3">
        <Bell size={18} color="#24478F" />
        <span className="font-semibold text-sm" style={{ color: "#24478F" }}>
          Нэвтрэх хүсэлт ({requests.length})
        </span>
      </div>
      <div className="space-y-2 max-h-72 overflow-y-auto">
        {requests.map((r) => {
          const student = (students || []).find((s) => s.id === r.studentId) || null;
          const className =
            (student && (classes || []).find((c) => c.id === student.classId)?.name) || r.className || "";
          const name = studentDisplayName(student) || r.studentName || r.username;
          const username = student?.username || r.username;
          const no = student?.studentNo;
          return (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2" style={{ background: "#FFFFFF", border: "1px solid #E6EAF2" }}>
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  {no != null ? `${no}. ` : ""}
                  {name}
                </div>
                <div className="text-xs" style={{ color: "#64748B" }}>
                  {className ? `${className} анги · ` : ""}@{username}
                  {r.createdAt ? ` · ${fmtDate(r.createdAt)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => onReject(r.id)}
                  className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                >
                  Татгалзах
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => onApprove(r.id)}
                  className="cn-btn-primary rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40 flex items-center gap-1"
                >
                  {busyId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  Зөвшөөрөх
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TeacherPageHeader({ tab, requests = [], students = [], classes = [], busyId, onApprove, onReject }) {
  const [open, setOpen] = useState(false);
  const titles = {
    home: "Самбар",
    class: "Анги",
    lesson: "Хичээл",
    quiz: "Шалгалт",
    results: "Үр дүн",
    tulaan: "Тулаан",
    header: "Толгойн тохиргоо",
  };
  const now = new Date();
  const weekdays = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
  const dateLabel = `${now.getFullYear()} оны ${now.getMonth() + 1}-р сарын ${now.getDate()}, ${weekdays[now.getDay()]}`;
  const count = requests.length;
  return (
    <header
      className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-8 py-4"
      style={{ background: "rgba(244,246,251,0.92)", borderBottom: "1px solid #E6EAF2", backdropFilter: "blur(10px)" }}
    >
      <h1 className="text-lg font-semibold tracking-tight" style={{ color: "#0F172A" }}>{titles[tab] || "Самбар"}</h1>
      <div className="flex items-center gap-3 shrink-0">
        <p className="text-sm font-medium" style={{ color: "#64748B" }}>{dateLabel}</p>
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="relative flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: "#FFFFFF", border: "1px solid #E6EAF2", color: "#1D4ED8" }}
            title="Мэдэгдэл"
            aria-label="Мэдэгдэл"
          >
            <Bell size={16} />
            {count > 0 ? (
              <span
                className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full text-[10px] font-semibold leading-4 text-center"
                style={{ background: "#9A3324", color: "#FFFFFF" }}
              >
                {count > 9 ? "9+" : count}
              </span>
            ) : null}
          </button>
          {open ? (
            <div
              className="absolute right-0 mt-2 w-80 max-w-[80vw] rounded-2xl p-3"
              style={{ background: "#FFFFFF", border: "1px solid #E6EAF2", boxShadow: "0 16px 40px rgba(15,23,42,0.12)" }}
            >
              <div className="text-sm font-semibold mb-2" style={{ color: "#0F172A" }}>Мэдэгдэл</div>
              {count === 0 ? (
                <p className="text-sm py-3" style={{ color: "#64748B" }}>Шинэ мэдэгдэл алга.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {requests.map((r) => {
                    const student = (students || []).find((s) => s.id === r.studentId) || null;
                    const className =
                      (student && (classes || []).find((c) => c.id === student.classId)?.name) || r.className || "";
                    const name = studentDisplayName(student) || r.studentName || r.username;
                    const username = student?.username || r.username;
                    return (
                      <div key={r.id} className="rounded-xl px-3 py-2" style={{ background: "#F4F6FB" }}>
                        <div className="text-sm font-medium" style={{ color: "#0F172A" }}>{name}</div>
                        <div className="text-xs mt-0.5" style={{ color: "#64748B" }}>
                          {className ? `${className} анги · ` : ""}@{username} нэвтрэхийг хүсэж байна
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => onReject(r.id)}
                            className="cn-btn-secondary rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-40"
                          >
                            Татгалзах
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => onApprove(r.id)}
                            className="cn-btn-primary rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-40"
                          >
                            Зөвшөөрөх
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function TeacherSideNav({ tab, setTab, email, avatarUrl, avatarBusy, headerName, headerTitle, headerSubtitle, onOpenHeader, onExit }) {
  const items = [
    { key: "home", label: "Самбар", icon: LayoutDashboard },
    { key: "class", label: "Анги", icon: School },
    { key: "lesson", label: "Хичээл", icon: PencilLine },
    { key: "quiz", label: "Шалгалт", icon: ClipboardList },
    { key: "tulaan", label: "Тулаан", icon: Swords },
    { key: "results", label: "Үр дүн", icon: Trophy },
  ];
  const activeKey = items.some((item) => item.key === tab) ? tab : "";
  const name = String(headerName || "").trim();
  const title = subjectTeacherHeading(headerTitle);
  const subtitle = String(headerSubtitle || "").trim() || HEADER_SUBTITLE_DEFAULT;
  function ProfileCard() {
    return (
      <button
        type="button"
        onClick={onOpenHeader}
        className="w-full rounded-2xl p-3 text-left"
        style={{ background: "#F4F6FB", border: "1px solid #E6EAF2" }}
        title="Толгойн тохиргоо"
      >
        <span className="flex items-center gap-3">
          <ProfileMark email={email} avatarUrl={avatarUrl} busy={avatarBusy} size="sm" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold truncate" style={{ color: "#0F172A" }}>{name || "Багш"}</span>
            <span className="block text-xs mt-0.5 leading-snug" style={{ color: "#1D4ED8" }}>{title}</span>
          </span>
        </span>
        <span className="block text-xs mt-2 leading-relaxed line-clamp-3" style={{ color: "#64748B" }}>{subtitle}</span>
      </button>
    );
  }
  return (
    <>
      <aside
        className="hidden md:flex fixed inset-y-0 left-0 z-30 w-72 flex-col px-3 py-4"
        style={{ background: "#FFFFFF", borderRight: "1px solid #E6EAF2" }}
      >
        <div className="mb-4"><ProfileCard /></div>
        <nav className="flex flex-col gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.key === activeKey;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-left"
                style={{
                  background: active ? "#EAF0FB" : "transparent",
                  color: active ? "#1D4ED8" : "#334155",
                }}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={onExit}
          className="cn-btn-secondary mt-auto flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold"
        >
          <ArrowLeft size={16} />
          Гарах
        </button>
      </aside>
      <div className="md:hidden px-4 pt-4" style={{ background: "#FFFFFF", borderBottom: "1px solid #E6EAF2" }}>
        <ProfileCard />
        <div className="flex gap-2 overflow-x-auto mt-3">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.key === activeKey;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-2 mb-3 text-xs font-medium"
              style={{
                background: active ? "#EAF0FB" : "#F8FAFC",
                color: active ? "#1D4ED8" : "#334155",
              }}
            >
              <Icon size={14} />
              {item.label}
            </button>
          );
        })}
        </div>
      </div>
    </>
  );
}

function pageDateLabel() {
  const now = new Date();
  const weekdays = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
  return `${now.getFullYear()} оны ${now.getMonth() + 1}-р сарын ${now.getDate()}, ${weekdays[now.getDay()]}`;
}

function StudentPageHeader({ tab }) {
  const titles = {
    home: "Самбар",
    lessons: "Хичээл",
    lesson: "Хичээл",
    quizzes: "Шалгалт",
    quiz: "Шалгалт",
    "quiz-result": "Шалгалт",
    tulaan: "Тулаан",
    scores: "Үр дүн",
  };
  const [open, setOpen] = useState(false);
  return (
    <header
      className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-8 py-4"
      style={{ background: "rgba(244,246,251,0.92)", borderBottom: "1px solid #E6EAF2", backdropFilter: "blur(10px)" }}
    >
      <h1 className="text-lg font-semibold tracking-tight" style={{ color: "#0F172A" }}>{titles[tab] || "Самбар"}</h1>
      <div className="flex items-center gap-3 shrink-0">
        <p className="text-sm font-medium" style={{ color: "#64748B" }}>{pageDateLabel()}</p>
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="relative flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: "#FFFFFF", border: "1px solid #E6EAF2", color: "#1D4ED8" }}
            title="Мэдэгдэл"
            aria-label="Мэдэгдэл"
          >
            <Bell size={16} />
          </button>
          {open ? (
            <div
              className="absolute right-0 mt-2 w-80 max-w-[80vw] rounded-2xl p-3"
              style={{ background: "#FFFFFF", border: "1px solid #E6EAF2", boxShadow: "0 16px 40px rgba(15,23,42,0.12)" }}
            >
              <div className="text-sm font-semibold mb-2" style={{ color: "#0F172A" }}>Мэдэгдэл</div>
              <p className="text-sm py-3" style={{ color: "#64748B" }}>Шинэ мэдэгдэл алга.</p>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function StudentSideNav({ tab, setTab, name, username, className, grade, locked, onExit, battleAttention }) {
  const items = [
    { key: "home", label: "Самбар", icon: LayoutDashboard },
    { key: "lessons", label: "Хичээл", icon: PencilLine },
    { key: "quizzes", label: "Шалгалт", icon: ClipboardList },
    { key: "tulaan", label: "Тулаан", icon: Swords },
    { key: "scores", label: "Үр дүн", icon: Trophy },
  ];
  const activeKey = tab === "lesson" ? "lessons" : tab === "quiz" || tab === "quiz-result" ? "quizzes" : tab;
  const [warn, setWarn] = useState(false);
  const classLine = [Number.isFinite(Number(grade)) && Number(grade) > 0 ? `${Number(grade)}-р анги` : "", className].filter(Boolean).join(" · ");
  function go(key) {
    if (locked) {
      setWarn(true);
      return;
    }
    if (key) setTab(key);
  }
  function exit() {
    if (locked) {
      setWarn(true);
      return;
    }
    onExit();
  }
  function ProfileCard() {
    return (
      <div className="w-full rounded-2xl p-3 text-left" style={{ background: "#F4F6FB", border: "1px solid #E6EAF2" }}>
        <span className="flex items-center gap-3">
          <ProfileMark email={name || "С"} size="sm" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold truncate" style={{ color: "#0F172A" }}>{name || "Сурагч"}</span>
            <span className="block text-xs mt-0.5 leading-snug truncate" style={{ color: "#1D4ED8" }}>{classLine || "Сурагч"}</span>
          </span>
        </span>
        <span className="block text-xs mt-2 leading-relaxed truncate" style={{ color: "#64748B" }}>
          {username ? `@${username}` : "Хичээл, шалгалт, үр дүн"}
        </span>
      </div>
    );
  }
  return (
    <>
      {warn ? (
        <NoticeModal
          title="Шалгалт үргэлжилж байна"
          text="Шалгалт эхэлсэн тул одоо гарах боломжгүй. Шалгалтыг дуусгах эсвэл хугацаа дуусахыг хүлээнэ үү."
          onClose={() => setWarn(false)}
        />
      ) : null}
      <aside
        className="hidden md:flex fixed inset-y-0 left-0 z-30 w-72 flex-col px-3 py-4"
        style={{ background: "#FFFFFF", borderRight: "1px solid #E6EAF2" }}
      >
        <div className="mb-4"><ProfileCard /></div>
        <nav className="flex flex-col gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.key === activeKey;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-left"
                style={{
                  background: active ? "#EAF0FB" : "transparent",
                  color: active ? "#1D4ED8" : "#334155",
                }}
              >
                <Icon size={18} />
                {item.label}
                {item.key === "tulaan" && battleAttention && !active ? (
                  <span className="ml-auto h-2 w-2 rounded-full" style={{ background: "#9A3324" }} />
                ) : null}
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={exit}
          className="cn-btn-secondary mt-auto flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold"
        >
          {locked ? <Lock size={16} /> : <ArrowLeft size={16} />}
          Гарах
        </button>
      </aside>
      <div className="md:hidden px-4 pt-4" style={{ background: "#FFFFFF", borderBottom: "1px solid #E6EAF2" }}>
        <ProfileCard />
        <div className="flex gap-2 overflow-x-auto mt-3">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.key === activeKey;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-2 mb-3 text-xs font-medium"
                style={{
                  background: active ? "#EAF0FB" : "#F8FAFC",
                  color: active ? "#1D4ED8" : "#334155",
                }}
              >
                <Icon size={14} />
                {item.label}
                {item.key === "tulaan" && battleAttention && !active ? (
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#9A3324" }} />
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={exit}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-2 mb-3 text-xs font-medium"
            style={{ background: "#F8FAFC", color: "#334155" }}
          >
            {locked ? <Lock size={14} /> : <ArrowLeft size={14} />}
            Гарах
          </button>
        </div>
      </div>
    </>
  );
}

function TopBar({ role, studentName, studentUsername, studentClassName, teacherEmail, onExit, exitLocked }) {
  const [warn, setWarn] = useState(false);
  return (
    <div className="flex items-center justify-between mb-5 pb-4" style={{ borderBottom: "1px solid #E6EAF2" }}>
      <button
        type="button"
        onClick={() => {
          if (exitLocked) {
            setWarn(true);
            return;
          }
          onExit();
        }}
        className="flex items-center gap-1.5 text-sm"
        style={{ color: exitLocked ? "#94A3B8" : "#64748B", cursor: exitLocked ? "not-allowed" : "pointer" }}
        title={exitLocked ? "Шалгалт үргэлжилж байна" : "Гарах"}
      >
        {exitLocked ? <Lock size={16} /> : <ArrowLeft size={16} />} Гарах
      </button>
      {warn ? (
        <NoticeModal
          title="Шалгалт үргэлжилж байна"
          text="Шалгалт эхэлсэн тул одоо гарах боломжгүй. Шалгалтыг дуусгах эсвэл хугацаа дуусахыг хүлээнэ үү."
          onClose={() => setWarn(false)}
        />
      ) : null}
      <div className="flex items-center gap-2">
        {role === "student" && (
          <span className="text-sm text-right" style={{ color: "#64748B" }}>
            <strong>{studentName}</strong>
            {studentUsername ? (
              <span className="block text-xs">
                @{studentUsername}
                {studentClassName ? ` · ${studentClassName} анги` : ""}
              </span>
            ) : null}
          </span>
        )}
        {role === "teacher" && teacherEmail && (
          <span className="text-sm" style={{ color: "#64748B" }}>
            Багш: <strong>{teacherEmail}</strong>
          </span>
        )}
        <span className="cn-tag">{role === "teacher" ? "Багшийн горим" : "Сурагчийн горим"}</span>
      </div>
    </div>
  );
}

function NoticeModal({ title, text, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ background: "rgba(43,42,37,0.35)" }}>
      <div className="cn-card rounded-xl p-5 w-full max-w-sm">
        <div className="font-semibold mb-2" style={{ color: "#24478F" }}>{title}</div>
        <p className="text-sm mb-4" style={{ color: "#64748B" }}>{text}</p>
        <button type="button" onClick={onClose} className="cn-btn-primary w-full rounded-md py-2 text-sm font-medium">
          Ойлголоо
        </button>
      </div>
    </div>
  );
}

function ImageLightbox({ src, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  if (!src) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6"
      style={{ background: "rgba(22, 28, 45, 0.86)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Томруулсан зураг"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-3 right-3 rounded-md p-2"
        style={{ background: "#FFFFFF", color: "#24478F" }}
        title="Хаах"
        aria-label="Хаах"
      >
        <X size={18} />
      </button>
      <img
        src={src}
        alt=""
        className="rounded-md object-contain shadow-lg"
        style={{
          maxHeight: "90vh",
          maxWidth: "94vw",
          background: "#FFFFFF",
        }}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}

function ZoomableImage({ src, className, style, alt = "" }) {
  const [open, setOpen] = useState(false);
  if (!src) return null;
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.stopPropagation();
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="relative inline-block max-w-full align-top"
        title="Дарж томруулж харна"
        style={{ cursor: "zoom-in" }}
      >
        <img src={src} alt={alt} className={className} style={style} />
        <span
          className="absolute bottom-1 right-1 rounded p-0.5 pointer-events-none"
          style={{ background: "rgba(36,71,143,0.88)", color: "#FFFFFF" }}
        >
          <ZoomIn size={12} />
        </span>
      </span>
      {open ? <ImageLightbox src={src} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NavCard({ icon, label, sub, onClick }) {
  return (
    <button onClick={onClick} className="cn-card rounded-xl p-5 text-left transition-transform hover:-translate-y-0.5">
      {icon}
      <div className="font-semibold mt-3" style={{ color: "#0F172A" }}>{label}</div>
      <div className="text-xs mt-1" style={{ color: "#64748B" }}>{sub}</div>
    </button>
  );
}

function ProfileMark({ email, avatarUrl, busy, size = "md", tone = "light" }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [avatarUrl]);
  const letter = (email || "Б").trim().charAt(0).toUpperCase();
  const showPhoto = Boolean(avatarUrl) && !broken;
  const box = size === "lg" ? "h-20 w-20 text-2xl" : size === "sm" ? "h-11 w-11 text-base" : "h-14 w-14 sm:h-16 sm:w-16 text-xl";
  const frame = tone === "light"
    ? { background: "#EAF0FB", border: "1px solid #C9D4EA", color: "#1D4ED8", boxShadow: "0 8px 18px rgba(29, 78, 216, 0.12)" }
    : { background: "#EAEFF8", border: "1px solid #C9D4EA", color: "#24478F" };
  return (
    <span className={"relative block overflow-hidden rounded-full " + box} style={frame}>
      {showPhoto ? (
        <img
          src={avatarUrl}
          alt=""
          className="absolute inset-0 h-full w-full max-w-none object-cover"
          style={{ objectPosition: "center 20%" }}
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center font-semibold">{letter}</span>
      )}
      {busy ? (
        <span className="absolute inset-0 flex items-center justify-center" style={{ background: tone === "light" ? "rgba(28,54,112,0.5)" : "rgba(251,249,242,0.72)" }}>
          <Loader2 size={16} className="animate-spin" color={tone === "light" ? "#FFFFFF" : "#24478F"} />
        </span>
      ) : null}
    </span>
  );
}

function TeacherHome({
  setTab,
  lessons,
  quizzes,
  attempts,
  classes,
  subjects,
  students,
}) {
  const openQuizzes = quizzes.filter((q) => q.isOpen && !q.isPaper).length;
  const recent = attempts.slice(0, 5);
  const stats = [
    { label: "Анги", value: classes.length },
    { label: "Сурагч", value: students.length },
    { label: "Материал", value: lessons.length },
    { label: "Нээлттэй шалгалт", value: openQuizzes },
  ];
  const actions = [
    {
      key: "class",
      icon: School,
      label: "Анги",
      hint: "Анги үүсгэж, сурагч бүртгэнэ",
      stat: `${classes.length} анги · ${students.length} сурагч`,
      tone: "#24478F",
      wash: "#EAEFF8",
    },
    {
      key: "lesson",
      icon: PencilLine,
      label: "Хичээл",
      hint: "Хичээл, материал нэмнэ",
      stat: `${subjects.length} хичээл · ${lessons.length} материал`,
      tone: "#1F6B4A",
      wash: "#E4F0E9",
    },
    {
      key: "quiz",
      icon: ClipboardList,
      label: "Шалгалт",
      hint: "Шалгалт үүсгэж, нээнэ",
      stat: `${quizzes.filter((q) => !q.isPaper).length} шалгалт · ${openQuizzes} нээлттэй`,
      tone: "#8A5A00",
      wash: "#F8F0DC",
    },
    {
      key: "results",
      icon: Trophy,
      label: "Үр дүн",
      hint: "Сурагчдын оноог харна",
      stat: `${attempts.length} оролдлого`,
      tone: "#7A3E6D",
      wash: "#F4E8F1",
    },
  ];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="cn-card rounded-2xl px-4 py-4">
              <div className="text-2xl font-semibold tabular-nums leading-none" style={{ color: "#0F172A" }}>{s.value}</div>
              <div className="text-xs mt-2" style={{ color: "#64748B" }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.key}
                type="button"
                onClick={() => setTab(a.key)}
                className="cn-card group rounded-2xl p-5 text-left flex flex-col min-h-[148px] transition-transform hover:-translate-y-0.5"
              >
                <span className="flex items-center justify-between">
                  <span
                    className="w-11 h-11 rounded-xl flex items-center justify-center"
                    style={{ background: a.wash, color: a.tone }}
                  >
                    <Icon size={20} />
                  </span>
                  <ChevronRight
                    size={18}
                    className="transition-transform group-hover:translate-x-0.5"
                    color="#94A3B8"
                  />
                </span>
                <span className="font-semibold text-lg mt-4 block" style={{ color: "#0F172A" }}>{a.label}</span>
                <span className="text-sm block mt-1" style={{ color: "#64748B" }}>{a.hint}</span>
                <span className="text-xs font-medium block mt-auto pt-4" style={{ color: a.tone }}>{a.stat}</span>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="cn-card rounded-2xl p-5 xl:sticky xl:top-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="font-semibold text-sm" style={{ color: "#0F172A" }}>Сүүлийн оролдлогууд</h3>
          {attempts.length > 0 && (
            <button
              type="button"
              onClick={() => setTab("results")}
              className="text-xs font-medium"
              style={{ color: "#24478F" }}
            >
              Бүгдийг харах
            </button>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="text-sm py-6 leading-relaxed" style={{ color: "#64748B" }}>
            Одоогоор шалгалтын оролдлого алга. Анги, шалгалтаа бэлдээд сурагчдаа нээж өгнө үү.
          </p>
        ) : (
          <ul>
            {recent.map((a) => {
              const pct = a.total ? Math.round((a.score / a.total) * 100) : 0;
              const tone = pct >= 80 ? "#2F6F4E" : pct >= 50 ? "#24478F" : "#9A3324";
              const wash = pct >= 80 ? "#E4F0E9" : pct >= 50 ? "#EAEFF8" : "#FBE7E4";
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 border-b last:border-b-0" style={{ borderColor: "#E6EAF2" }}>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{a.studentName}</div>
                    <div className="text-xs truncate" style={{ color: "#64748B" }}>
                      {a.quizTitle}
                      {a.subject ? ` · ${a.subject}` : ""}
                      {a.date ? ` · ${fmtDate(a.date)}` : ""}
                    </div>
                  </div>
                  <span
                    className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums"
                    style={{ background: wash, color: tone }}
                  >
                    {a.score}/{a.total}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}

function HeaderSettings({
  email,
  avatarUrl,
  avatarBusy,
  onAvatar,
  headerName,
  headerTitle,
  headerSubtitle,
  saving,
  onSave,
  onBack,
}) {
  const [name, setName] = useState(headerName);
  const [subjects, setSubjects] = useState(() => headerSubjectInputs(headerTitle));
  const [subtitle, setSubtitle] = useState(headerSubtitle || HEADER_SUBTITLE_DEFAULT);
  const title = formatHeaderSubjects(subjects);
  const subjectPreview = subjectTeacherHeading(title);

  return (
    <div>
      <BackRow onBack={onBack} title="Толгойн тохиргоо" />
      <form
        className="cn-card rounded-2xl p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (saving) return;
          onSave({ name, title, subtitle });
        }}
      >
        <div className="flex items-center gap-4 mb-6">
          <ProfileMark email={email} avatarUrl={avatarUrl} busy={avatarBusy} size="lg" tone="dark" />
          <div className="min-w-0">
            <div className="font-semibold" style={{ color: "#0F172A" }}>Профайл зураг</div>
            {email ? <div className="text-xs truncate mt-0.5" style={{ color: "#64748B" }}>{email}</div> : null}
            <label className={"cn-btn-secondary mt-3 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium " + (avatarBusy ? "opacity-50 pointer-events-none" : "cursor-pointer")}>
              {avatarBusy ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
              Зураг солих
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={avatarBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onAvatar?.(file);
                }}
              />
            </label>
          </div>
        </div>

        <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Харагдах нэр</label>
        <input
          className="cn-input w-full px-3 py-2 text-sm mb-1"
          value={name}
          maxLength={80}
          placeholder="Жишээ: Н. Баасанжав"
          onChange={(e) => setName(e.target.value)}
        />
        <p className="text-xs mb-4" style={{ color: "#64748B" }}>Толгойн гарчгийн дээр харагдана. Хоосон бол нуугдана.</p>

        <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Судлагдахуун</label>
        <div className="space-y-2 mb-2">
          {subjects.map((subject, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                className="cn-input flex-1 min-w-0 px-3 py-2 text-sm"
                value={subject}
                maxLength={HEADER_SUBJECT_NAME_MAX}
                placeholder={index === 0 ? "Жишээ: Математик" : "Жишээ: Физик"}
                onChange={(e) => {
                  const value = e.target.value;
                  setSubjects((list) => list.map((item, i) => (i === index ? value : item)));
                }}
              />
              {subjects.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setSubjects((list) => list.filter((_, i) => i !== index))}
                  className="cn-btn-secondary rounded-md px-2.5 py-2"
                  style={{ color: "#9A3324" }}
                  title="Хасах"
                  aria-label="Судлагдахуун хасах"
                >
                  <Trash2 size={14} />
                </button>
              ) : null}
            </div>
          ))}
        </div>
        {subjects.length < HEADER_SUBJECT_MAX ? (
          <button
            type="button"
            onClick={() => setSubjects((list) => [...list, ""])}
            className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 mb-2"
          >
            <Plus size={13} /> Судлагдахуун нэмэх
          </button>
        ) : null}
        <p className="text-xs mb-4" style={{ color: "#64748B" }}>
          {title
            ? `Толгой дээр «${subjectPreview}» гэж харагдана.`
            : "Нэгээс олон судлагдахуун нэмж болно. Хоосон бол «Багшийн самбар» гэж харагдана."}
        </p>

        <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Тайлбар</label>
        <textarea
          className="cn-textarea w-full px-3 py-2 text-sm mb-5"
          rows={3}
          maxLength={160}
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
        />

        <button type="submit" disabled={saving} className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50 inline-flex items-center gap-2">
          {saving ? <Loader2 size={14} className="animate-spin" /> : null}
          Хадгалах
        </button>
      </form>
    </div>
  );
}

/* ---------------- TEACHER ---------------- */

function TeacherView(props) {
  const {
    tab,
    setTab,
    lessons,
    quizzes,
    attempts,
    classes,
    subjects = [],
    students = [],
    teacherEmail,
    teacherAvatarUrl,
    teacherHeaderName,
    teacherHeaderTitle,
    teacherHeaderSubtitle,
    avatarBusy,
    headerSaving,
    onTeacherAvatar,
    onSaveHeaderSettings,
    typingCourse = [],
    saveTypingDrill,
    resetTypingDrill,
    typingSavingId,
    typingEditError,
    typingTableMissing,
    showTypingKeyboard = true,
    setTypingKeyboardVisible,
    updateSubjectGrade,
    assignLessonSubject,
  } = props;
  const [typingOpen, setTypingOpen] = useState(false);
  const openTyping = () => setTypingOpen(true);
  const typingWindow = typingOpen ? (
    <TypingCourseWindow
      course={typingCourse}
      onSave={saveTypingDrill}
      onReset={resetTypingDrill}
      savingId={typingSavingId}
      tableMissing={typingTableMissing}
      error={typingEditError}
      onClose={() => setTypingOpen(false)}
    />
  ) : null;

  if (tab === "home") {
    return (
      <>
        <TeacherHome
          setTab={setTab}
          lessons={lessons}
          quizzes={quizzes}
          attempts={attempts}
          classes={classes}
          subjects={subjects}
          students={students}
          teacherEmail={teacherEmail}
          teacherAvatarUrl={teacherAvatarUrl}
          teacherHeaderName={teacherHeaderName}
          teacherHeaderTitle={teacherHeaderTitle}
          teacherHeaderSubtitle={teacherHeaderSubtitle}
          avatarBusy={avatarBusy}
        />
        {typingWindow}
      </>
    );
  }

  if (tab === "header") {
    return (
      <HeaderSettings
        email={teacherEmail}
        avatarUrl={teacherAvatarUrl}
        avatarBusy={avatarBusy}
        onAvatar={onTeacherAvatar}
        headerName={teacherHeaderName}
        headerTitle={teacherHeaderTitle}
        headerSubtitle={teacherHeaderSubtitle}
        saving={headerSaving}
        onSave={onSaveHeaderSettings}
        onBack={() => setTab("home")}
      />
    );
  }

  if (tab === "class") return <ClassBuilder {...props} />;
  if (tab === "lesson") {
    return (
      <>
        <LessonBuilder {...props} updateSubjectGrade={updateSubjectGrade} assignLessonSubject={assignLessonSubject} />
        {typingWindow}
      </>
    );
  }
  if (tab === "quiz") return <QuizBuilder {...props} />;
  if (tab === "tulaan") {
    return (
      <TulaanPage
        students={students}
        classes={classes}
        typingCourse={typingCourse}
        showKeyboard={showTypingKeyboard}
        onToggleKeyboard={setTypingKeyboardVisible}
      />
    );
  }
  if (tab === "results") return <ResultsTable {...props} />;
  return null;
}

function BackRow({ onBack, title }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <button onClick={onBack} className="cn-btn-secondary rounded-md px-2 py-1.5"><ArrowLeft size={16} /></button>
      <h2 className="cn-hand text-3xl" style={{ color: "#24478F" }}>{title}</h2>
    </div>
  );
}

function SubjectSelect({ options = [], value, onChange }) {
  const extra = value && !options.includes(value) ? [value] : [];
  return (
    <div className="mb-3">
      <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Судлагдахуун</label>
      <select
        className="cn-select w-full px-3 py-2 text-sm"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{options.length ? "Судлагдахуун сонгоно уу" : "Эхлээд судлагдахуун нэмнэ үү"}</option>
        {options.map((name) => (
          <option key={name} value={name}>{name}</option>
        ))}
        {extra.map((n) => (
          <option key={`extra-${n}`} value={n}>{n}</option>
        ))}
      </select>
    </div>
  );
}

function ClassBuilder({
  setTab,
  classForm,
  setClassForm,
  addClass,
  classes,
  deleteClass,
  students,
  activeClassId,
  setActiveClassId,
  studentLastNameInput,
  setStudentLastNameInput,
  studentFirstNameInput,
  setStudentFirstNameInput,
  addStudentManual,
  importStudentsFromExcel,
  rebuildClassUsernames,
  deleteStudent,
  studentImportMsg,
  setStudentImportMsg,
  studentImportLoading,
}) {
  const [copiedId, setCopiedId] = useState(null);
  const fileRef = useRef(null);
  const activeClass = classes.find((c) => c.id === activeClassId) || null;
  const classStudents = sortStudents(students.filter((s) => s.classId === activeClassId));

  async function copyText(id, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  }

  function openClass(id) {
    setActiveClassId(id);
    setStudentImportMsg("");
    setStudentLastNameInput("");
    setStudentFirstNameInput("");
  }

  if (activeClass) {
    return (
      <div>
        <BackRow
          onBack={() => {
            setActiveClassId(null);
            setStudentImportMsg("");
          }}
          title={`${activeClass.name} ангийн сурагчид`}
        />

        <div className="cn-card rounded-xl p-5 mb-4">
          <div className="flex flex-wrap items-center gap-2 mb-4 text-sm" style={{ color: "#64748B" }}>
            <span>Нэгдэх код:</span>
            <code className="font-semibold tracking-wider px-2 py-0.5 rounded" style={{ background: "#E5EAF5", color: "#24478F" }}>
              {activeClass.joinCode}
            </code>
            <button type="button" onClick={() => copyText(`code-${activeClass.id}`, activeClass.joinCode)} style={{ color: "#24478F" }}>
              {copiedId === `code-${activeClass.id}` ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>

          <label className="text-sm font-medium block mb-2" style={{ color: "#0F172A" }}>Ганцаар нэмэх</label>
          <div className="grid sm:grid-cols-2 gap-2 mb-2">
            <input
              className="cn-input w-full px-3 py-2 text-sm"
              placeholder="Овог"
              value={studentLastNameInput}
              onChange={(e) => setStudentLastNameInput(e.target.value)}
            />
            <input
              className="cn-input w-full px-3 py-2 text-sm"
              placeholder="Нэр"
              value={studentFirstNameInput}
              onChange={(e) => setStudentFirstNameInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addStudentManual()}
            />
          </div>
          <p className="text-xs mb-3" style={{ color: "#64748B" }}>
            Нэвтрэх нэр: <code>{slugifyMn(activeClass.name)}-12</code> (анги + дэс дугаар).
          </p>
          <button
            onClick={addStudentManual}
            disabled={!studentLastNameInput.trim() || !studentFirstNameInput.trim()}
            className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40 flex items-center justify-center gap-1.5 mb-4"
          >
            <Plus size={15} /> Нэмэх
          </button>

          <div className="rounded-lg p-3" style={{ background: "#FFFFFF", border: "1px dashed #D5DCE8" }}>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <FileSpreadsheet size={18} color="#24478F" />
              <span className="text-sm font-semibold" style={{ color: "#24478F" }}>Excel-ээс оруулах</span>
            </div>
            <p className="text-xs mb-3" style={{ color: "#64748B" }}>
              .xlsx / .xls файл. Баганууд: <strong>№</strong>, <strong>Овог</strong>, <strong>Нэр</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={downloadStudentTemplate}
                className="cn-btn-secondary rounded-md px-3 py-2 text-xs font-medium flex items-center gap-1.5"
              >
                <Download size={14} /> Загвар татах
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={studentImportLoading}
                className="cn-btn-primary rounded-md px-3 py-2 text-xs font-medium disabled:opacity-40 flex items-center gap-1.5"
              >
                {studentImportLoading ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
                Excel сонгох
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) importStudentsFromExcel(file, activeClass.id);
                }}
              />
            </div>
            {studentImportMsg && (
              <p className="text-xs mt-3" style={{ color: studentImportMsg.includes("алдаа") || studentImportMsg.includes("олдсонгүй") ? "#9A3324" : "#2F6F4E" }}>
                {studentImportMsg}
              </p>
            )}
          </div>
        </div>

        <h3 className="text-sm font-semibold mb-3" style={{ color: "#64748B" }}>
          Бүртгэлтэй сурагчид ({classStudents.length})
        </h3>
        {classStudents.length > 0 ? (
          <div className="mb-3">
            <button
              type="button"
              disabled={studentImportLoading}
              onClick={async () => {
                setStudentImportMsg("");
                const res = await rebuildClassUsernames?.(activeClass.id);
                if (res?.ok) {
                  setStudentImportMsg(
                    res.updated
                      ? `${res.updated} нэвтрэх нэр шинэчлэгдлээ (жишээ: ${slugifyMn(activeClass.name)}-12).`
                      : "Нэвтрэх нэрс аль хэдийн шинэ форматтай байна."
                  );
                }
              }}
              className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40"
            >
              Нэвтрэх нэрийг шинэчлэх
            </button>
          </div>
        ) : null}
        {classStudents.length === 0 ? (
          <EmptyState text="Одоогоор сурагч бүртгээгүй байна. Ганцаар нэмэх эсвэл Excel оруулна уу." />
        ) : (
          <div className="space-y-2">
            {classStudents.map((s) => (
              <div key={s.id} className="cn-card rounded-lg p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold"
                    style={{ background: "#E5EAF5", color: "#24478F" }}
                  >
                    {s.studentNo ?? "–"}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      {studentDisplayName(s)}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-xs" style={{ color: "#64748B" }}>Нэвтрэх нэр:</span>
                      <code className="text-xs font-semibold px-1.5 py-0.5 rounded" style={{ background: "#E5EAF5", color: "#24478F" }}>
                        {s.username}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(`user-${s.id}`, s.username)}
                        className="p-0.5"
                        title="Нэвтрэх нэр хуулах"
                        style={{ color: "#24478F" }}
                      >
                        {copiedId === `user-${s.id}` ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                </div>
                <button onClick={() => deleteStudent(s.id)} style={{ color: "#9A3324" }} className="shrink-0">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <BackRow onBack={() => setTab("home")} title="Анги үүсгэх" />
      <div className="cn-card rounded-xl p-5 mb-6">
        <p className="text-sm mb-4" style={{ color: "#64748B" }}>
          Ангийн дугаар болон үсгийг сонгоод хадгална. Дараа нь анги дээр дарж сурагчдаа бүртгэнэ.
        </p>
        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Анги</label>
            <select
              className="cn-select w-full px-3 py-2 text-sm"
              value={classForm.grade}
              onChange={(e) => setClassForm((f) => ({ ...f, grade: Number(e.target.value) }))}
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>{g}-р анги</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>Бүлэг</label>
            <select
              className="cn-select w-full px-3 py-2 text-sm"
              value={classForm.section}
              onChange={(e) => setClassForm((f) => ({ ...f, section: e.target.value }))}
            >
              {CLASS_SECTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="mb-4 text-sm" style={{ color: "#64748B" }}>
          Нэр: <strong style={{ color: "#24478F" }}>{classForm.grade}{classForm.section}</strong>
        </div>
        <button
          onClick={addClass}
          className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium flex items-center gap-1.5"
        >
          <Plus size={15} /> Анги хадгалах
        </button>
      </div>

      <h3 className="text-sm font-semibold mb-3" style={{ color: "#64748B" }}>Миний ангиуд ({classes.length})</h3>
      {classes.length === 0 ? (
        <EmptyState text="Одоогоор анги үүсгээгүй байна." />
      ) : (
        <div className="space-y-2">
          {classes.map((c) => {
            const count = students.filter((s) => s.classId === c.id).length;
            return (
              <div key={c.id} className="cn-card rounded-lg p-3 flex items-center justify-between gap-3">
                <button type="button" onClick={() => openClass(c.id)} className="text-left min-w-0 flex-1">
                  <div className="text-sm font-medium" style={{ color: "#24478F" }}>{c.name} анги</div>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="text-xs" style={{ color: "#64748B" }}>{count} сурагч</span>
                    <span className="text-xs" style={{ color: "#64748B" }}>·</span>
                    <span className="text-xs" style={{ color: "#64748B" }}>Код:</span>
                    <code className="text-xs font-semibold tracking-wider px-2 py-0.5 rounded" style={{ background: "#E5EAF5", color: "#24478F" }}>
                      {c.joinCode}
                    </code>
                  </div>
                  <div className="text-xs mt-1 underline" style={{ color: "#24478F" }}>Сурагчид бүртгэх →</div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(`code-${c.id}`, c.joinCode)}
                    className="p-1 rounded"
                    title="Код хуулах"
                    style={{ color: "#24478F" }}
                  >
                    {copiedId === `code-${c.id}` ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                  <button onClick={() => deleteClass(c.id)} style={{ color: "#9A3324" }}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PptViewer({ url, name }) {
  if (!url) return null;
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="text-xs font-medium truncate" style={{ color: "#24478F" }}>{name || "PowerPoint"}</span>
        <a
          href={officeViewUrl(url)}
          target="_blank"
          rel="noreferrer"
          className="text-xs underline shrink-0"
          style={{ color: "#24478F" }}
        >
          Бүтэн дэлгэц
        </a>
      </div>
      <div className="rounded-lg overflow-hidden border" style={{ borderColor: "#E6EAF2", background: "#F8FAFC" }}>
        <iframe
          title={name || "PowerPoint"}
          src={officeEmbedUrl(url)}
          className="w-full bg-white"
          style={{ height: "min(72vh, 640px)", border: 0 }}
          allowFullScreen
        />
      </div>
    </div>
  );
}

function subjectNameKey(name) {
  return String(name || "").trim().toLowerCase();
}

function materialMatchesSubject(material, subject, subjects) {
  if (!material || !subject) return false;
  if (material.subjectId) return material.subjectId === subject.id;
  if (!subjectNameKey(material.subject) || subjectNameKey(material.subject) !== subjectNameKey(subject.name)) return false;
  if (material.grade != null) return material.grade === subject.grade;
  const named = subjects.filter((item) => subjectNameKey(item.name) === subjectNameKey(material.subject));
  return named.length === 1;
}

function materialsForSubject(materials, subject, subjects) {
  return materials.filter((material) => materialMatchesSubject(material, subject, subjects));
}

function normalizeFolderName(name) {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isTypingFolderName(name) {
  const key = normalizeFolderName(name);
  return key.includes("гарын хурууны зөв байрлалаар") && key.includes("бичих технологи");
}

function folderOpensTyping(groups, folder) {
  const seen = new Set();
  let current = folder;
  while (current && !seen.has(current.id)) {
    if (isTypingFolderName(current.name)) return true;
    seen.add(current.id);
    current = groups.find((item) => item.id === current.parentId) || null;
  }
  return false;
}

function descendantGroupIds(groups, rootId) {
  const ids = [];
  const queue = [rootId];
  while (queue.length) {
    const current = queue.pop();
    groups.forEach((group) => {
      if (group.parentId !== current) return;
      ids.push(group.id);
      queue.push(group.id);
    });
  }
  return ids;
}

function LessonBuilder({
  setTab,
  lessonForm,
  setLessonForm,
  addLesson,
  lessonSaving,
  lessons,
  deleteLesson,
  subjects = [],
  addSubject,
  deleteSubject,
  updateSubjectGrade,
  assignLessonSubject,
  lessonGroups = [],
  lessonGroupsMissing = false,
  addLessonGroup,
  renameLessonGroup,
  deleteLessonGroup,
  moveLessonToGroup,
  typingCourse = [],
  saveTypingDrill,
  resetTypingDrill,
  typingSavingId,
  typingTableMissing = false,
  typingEditError = "",
  showTypingKeyboard = true,
  setTypingKeyboardVisible,
}) {
  const [subjectName, setSubjectName] = useState("");
  const [addGrade, setAddGrade] = useState(6);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [addingGroup, setAddingGroup] = useState(false);
  const [folderGrade, setFolderGrade] = useState(null);
  const [subgroupParentId, setSubgroupParentId] = useState(null);
  const [folderDraft, setFolderDraft] = useState("");
  const [addingSubject, setAddingSubject] = useState(false);
  const [subjectError, setSubjectError] = useState("");
  const [previewId, setPreviewId] = useState(null);
  const [fileError, setFileError] = useState("");
  const fileInputRef = useRef(null);
  const slideCount = lessons.filter((l) => l.fileUrl || l.fileName).length;
  const subjectGrades = [6, 7, 8, 9, 10, 11, 12];
  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) || null;
  const canSave = Boolean(
    selectedSubject
    && lessonForm.subjectId === selectedSubject.id
    && lessonForm.title.trim()
    && (lessonForm.content.trim() || lessonForm.file)
  );
  const visibleLessons = selectedSubject
    ? materialsForSubject(lessons, selectedSubject, subjects)
    : [];
  const subjectGroups = selectedSubject
    ? lessonGroups
      .filter((group) => (
        group.subjectId === selectedSubject.id
        || (!group.subjectId && group.grade === selectedSubject.grade)
      ))
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "mn"))
    : [];
  const activeGroup = lessonGroups.find((group) => group.id === selectedGroupId) || null;
  const typingFolder = folderOpensTyping(lessonGroups, activeGroup);
  const shownGroups = !activeGroup
    ? subjectGroups
    : [activeGroup, ...subjectGroups.filter((group) => descendantGroupIds(subjectGroups, activeGroup.id).includes(group.id))];
  const ungroupedLessons = activeGroup
    ? []
    : visibleLessons.filter((item) => !subjectGroups.some((group) => group.id === item.groupId));
  const looseLessons = lessons.filter((material) => !subjects.some((subject) => materialMatchesSubject(material, subject, subjects)));
  const lessonStats = [
    { label: "Хичээл", value: subjects.length },
    { label: "Материал", value: lessons.length },
    { label: "Танилцуулга", value: slideCount },
  ];

  useEffect(() => {
    if (selectedSubjectId && subjects.some((s) => s.id === selectedSubjectId)) return;
    const ranked = [...subjects].sort((a, b) => (a.grade || 99) - (b.grade || 99) || a.name.localeCompare(b.name, "mn"));
    const first = ranked[0];
    setSelectedSubjectId(first?.id || null);
    setSelectedGroupId(null);
    if (first) setLessonForm((f) => ({ ...f, subject: first.name, subjectId: first.id, grade: first.grade ?? null, groupId: null }));
  }, [subjects, selectedSubjectId, setLessonForm]);

  useEffect(() => {
    if (!selectedGroupId) return;
    if (!lessonGroups.some((group) => group.id === selectedGroupId)) setSelectedGroupId(null);
  }, [lessonGroups, selectedGroupId]);

  async function handleAddSubject(e) {
    e?.preventDefault();
    if (!subjectName.trim() || addingSubject) return;
    setAddingSubject(true);
    setSubjectError("");
    let created = null;
    try {
      created = await addSubject?.(subjectName, addGrade);
    } catch {
      created = { error: "Хичээл үүсгэхэд алдаа гарлаа." };
    } finally {
      setAddingSubject(false);
    }
    if (created?.id) {
      setSubjectName("");
      setSubjectError("");
      setSelectedSubjectId(created.id);
      setSelectedGroupId(null);
      setLessonForm((f) => ({ ...f, subject: created.name, subjectId: created.id, grade: created.grade ?? addGrade, groupId: null }));
      return;
    }
    setSubjectError(created?.error || "Хичээл үүсгэхэд алдаа гарлаа.");
  }

  async function handleAddGroup(e) {
    e?.preventDefault();
    if (!groupName.trim() || addingGroup) return;
    const parent = activeGroup && !activeGroup.subjectId ? activeGroup : null;
    if (!parent && !selectedSubject?.grade) return;
    setAddingGroup(true);
    const created = await addLessonGroup?.({
      grade: parent?.grade || selectedSubject.grade,
      parentId: parent?.id || null,
      name: groupName,
    });
    setAddingGroup(false);
    if (created?.id) {
      setGroupName("");
      setSelectedGroupId(created.id);
      setLessonForm((f) => ({ ...f, groupId: created.id }));
    }
  }

  function renderGroupNav(subjectId) {
    if (subjectId !== selectedSubjectId) return null;
    if (!subjectGroups.length) return null;
    return (
      <div className="mt-1 ml-3 space-y-0.5">
        <button
          type="button"
          onClick={() => setSelectedGroupId(null)}
          className="w-full text-left rounded-md px-2 py-1 text-xs"
          style={{
            background: selectedGroupId ? "transparent" : "#EAEFF8",
            color: "#24478F",
          }}
        >
          Бүх материал
        </button>
        {subjectGroups.map((group) => {
          const count = visibleLessons.filter((item) => item.groupId === group.id).length;
          const active = group.id === selectedGroupId;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => {
                setSelectedGroupId(group.id);
                setLessonForm((f) => ({ ...f, groupId: group.id }));
              }}
              className="w-full flex items-center justify-between gap-2 text-left rounded-md px-2 py-1 text-xs"
              style={{
                background: active ? "#EAEFF8" : "transparent",
                color: "#0F172A",
              }}
            >
              <span className="inline-flex items-center gap-1 min-w-0">
                <Folder size={12} className="shrink-0" />
                <span className="truncate">{group.name}</span>
              </span>
              <span className="tabular-nums shrink-0" style={{ color: "#64748B" }}>{count}</span>
            </button>
          );
        })}
      </div>
    );
  }

  function renderFolderBranch(folder, grade) {
    const children = lessonGroups
      .filter((item) => item.parentId === folder.id)
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "mn"));
    const folderActive = folder.id === selectedGroupId;
    const typingLesson = isTypingFolderName(folder.name);
    return (
      <div key={folder.id} className="mb-1">
        <div
          className="flex items-center gap-1 rounded-lg pr-1"
          style={{
            background: folderActive ? "#EAEFF8" : "transparent",
            border: "1px solid " + (folderActive ? "#24478F" : "transparent"),
          }}
        >
          <button
            type="button"
            onClick={() => {
              setSelectedGroupId(folder.id);
              setLessonForm((f) => ({ ...f, groupId: folder.id }));
            }}
            className="flex-1 min-w-0 flex items-center gap-1 text-left px-2 py-1 text-xs"
            style={{ color: "#0F172A" }}
          >
            {typingLesson ? <Keyboard size={12} className="shrink-0" style={{ color: "#24478F" }} /> : <Folder size={12} className="shrink-0" style={{ color: "#24478F" }} />}
            <span className="truncate">{folder.name}</span>
          </button>
          {typingLesson ? null : (
          <button
            type="button"
            title="Дэд бүлэг үүсгэх"
            onClick={() => {
              setFolderGrade(null);
              if (subgroupParentId === folder.id) {
                setSubgroupParentId(null);
                return;
              }
              setSubgroupParentId(folder.id);
              setFolderDraft("");
            }}
            className="w-5 h-5 rounded inline-flex items-center justify-center shrink-0"
            style={{
              color: subgroupParentId === folder.id ? "#FFFFFF" : "#24478F",
              background: subgroupParentId === folder.id ? "#24478F" : "transparent",
            }}
          >
            <FolderPlus size={12} />
          </button>
          )}
        </div>
        {!typingLesson && subgroupParentId === folder.id ? (
          <form
            className="mt-1 ml-4 flex gap-1"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!folderDraft.trim() || addingGroup) return;
              setAddingGroup(true);
              const created = await addLessonGroup?.({ grade, parentId: folder.id, name: folderDraft });
              setAddingGroup(false);
              if (!created?.id) return;
              setFolderDraft("");
              setSubgroupParentId(null);
              setSelectedGroupId(created.id);
              setLessonForm((f) => ({ ...f, groupId: created.id }));
            }}
          >
            <input
              className="cn-input flex-1 min-w-0 px-2 py-1 text-xs"
              placeholder="Дэд бүлгийн нэр"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              maxLength={80}
              autoFocus
            />
            <button
              type="submit"
              disabled={!folderDraft.trim() || addingGroup}
              className="cn-btn-primary rounded-md px-2 py-1 disabled:opacity-40 shrink-0"
              title="Дэд бүлэг үүсгэх"
            >
              {addingGroup ? <Loader2 size={12} className="animate-spin" /> : <FolderPlus size={12} />}
            </button>
          </form>
        ) : null}
        {children.length > 0 ? (
          <div className="mt-0.5 ml-4 space-y-0.5">
            {children.map((child) => renderFolderBranch(child, grade))}
          </div>
        ) : null}
      </div>
    );
  }

  function renderMaterialRow(item) {
    const hasSlides = Boolean(item.fileUrl || item.fileName);
    const Icon = hasSlides ? Presentation : BookOpen;
    const groupLabel = subjectGroups.find((group) => group.id === item.groupId)?.name;
    return (
      <li key={item.id} className="py-3 border-b last:border-b-0" style={{ borderColor: "#E6EAF2" }}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                background: hasSlides ? "#EAEFF8" : "#E4F0E9",
                color: hasSlides ? "#24478F" : "#1F6B4A",
              }}
            >
              <Icon size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{item.title}</div>
              <div className="text-xs truncate mt-0.5" style={{ color: "#64748B" }}>
                {groupLabel || "Бүлэггүй"}
                {item.fileName ? ` · ${item.fileName}` : ""}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {subjectGroups.length > 0 ? (
              <select
                className="cn-select px-2 py-1 text-xs max-w-[9rem]"
                value={item.groupId && subjectGroups.some((group) => group.id === item.groupId) ? item.groupId : ""}
                onChange={(e) => moveLessonToGroup?.(item.id, e.target.value || null)}
                aria-label="Бүлэг"
              >
                <option value="">Бүлэггүй</option>
                {subjectGroups.filter((group) => !group.parentId).map((group) => (
                  <option key={group.id} value={group.id}>{group.name}</option>
                ))}
                {subjectGroups.filter((group) => group.parentId).map((group) => {
                  const parent = subjectGroups.find((item) => item.id === group.parentId);
                  return (
                    <option key={group.id} value={group.id}>{parent ? `${parent.name} · ` : ""}{group.name}</option>
                  );
                })}
              </select>
            ) : null}
            {item.fileUrl ? (
              <button
                type="button"
                onClick={() => setPreviewId((id) => (id === item.id ? null : item.id))}
                className="text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{
                  background: previewId === item.id ? "#24478F" : "#EAEFF8",
                  color: previewId === item.id ? "#FFFFFF" : "#24478F",
                }}
              >
                {previewId === item.id ? "Хаах" : "Харах"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => deleteLesson(item.id)}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center"
              style={{ background: "#FBE7E4", color: "#9A3324" }}
              title="Устгах"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
        {previewId === item.id && item.fileUrl ? <PptViewer url={item.fileUrl} name={item.fileName} /> : null}
      </li>
    );
  }

  return (
    <div>
      <section className="mb-5">
        <button
          type="button"
          onClick={() => setTab("home")}
          className="inline-flex items-center gap-1.5 text-sm font-medium"
          style={{ color: "#64748B" }}
        >
          <ArrowLeft size={14} />
          Багшийн самбар
        </button>
        <h2 className="text-3xl font-bold tracking-tight mt-3" style={{ color: "#0F172A" }}>Хичээлүүд</h2>
        <p className="text-sm mt-2 max-w-xl" style={{ color: "#64748B" }}>
          Заах хичээл, материал, танилцуулгаа нэг дороос удирдана.
        </p>
        <div className="grid grid-cols-3 gap-3 mt-5">
          {lessonStats.map((s) => (
            <div key={s.label} className="cn-card rounded-2xl px-4 py-4">
              <div className="text-2xl font-semibold tabular-nums leading-none" style={{ color: "#0F172A" }}>{s.value}</div>
              <div className="text-xs mt-2" style={{ color: "#64748B" }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-3 items-start">
        <aside className="cn-card rounded-2xl p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] overflow-y-auto">
          <h3 className="font-semibold mb-3" style={{ color: "#0F172A" }}>Хичээлийн жагсаалт</h3>
          <form onSubmit={handleAddSubject} className="space-y-2 mb-4">
            <select
              className="cn-select w-full px-3 py-2 text-sm"
              value={addGrade}
              onChange={(e) => setAddGrade(Number(e.target.value))}
            >
              {subjectGrades.map((grade) => (
                <option key={grade} value={grade}>{grade}-р анги</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                className="cn-input flex-1 min-w-0 px-3 py-2 text-sm"
                placeholder="Жишээ: Математик"
                value={subjectName}
                onChange={(e) => {
                  setSubjectName(e.target.value);
                  if (subjectError) setSubjectError("");
                }}
                maxLength={80}
              />
              <button
                type="submit"
                disabled={!subjectName.trim() || addingSubject}
                className="cn-btn-primary rounded-md px-3 py-2 text-sm font-medium disabled:opacity-40 shrink-0 inline-flex items-center gap-1.5"
              >
                {addingSubject ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Нэмэх
              </button>
            </div>
            {subjectError ? (
              <p className="text-xs" style={{ color: "#9A3324" }}>{subjectError}</p>
            ) : (
              <p className="text-xs" style={{ color: "#64748B" }}>Ангиа сонгоод заах хичээлийнхээ нэрийг бичээд Нэмэх дарна.</p>
            )}
          </form>
          <div className="space-y-4">
            {subjectGrades.map((grade) => {
              const group = subjects
                .filter((s) => s.grade === grade)
                .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "mn"));
              return (
                <div key={grade}>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      <div className="text-xs font-semibold truncate" style={{ color: "#24478F" }}>{grade}-р анги</div>
                      <button
                        type="button"
                        title="Бүлэг үүсгэх"
                        onClick={() => {
                          setSubgroupParentId(null);
                          if (folderGrade === grade) {
                            setFolderGrade(null);
                            return;
                          }
                          setFolderGrade(grade);
                          setFolderDraft("");
                        }}
                        className="w-5 h-5 rounded inline-flex items-center justify-center shrink-0"
                        style={{ color: folderGrade === grade ? "#FFFFFF" : "#24478F", background: folderGrade === grade ? "#24478F" : "transparent" }}
                      >
                        <FolderPlus size={14} />
                      </button>
                    </div>
                    <span className="text-xs tabular-nums shrink-0" style={{ color: "#64748B" }}>{group.length}</span>
                  </div>
                  {folderGrade === grade ? (
                    <form
                      className="mb-2 space-y-1.5"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!folderDraft.trim() || addingGroup) return;
                        setAddingGroup(true);
                        const created = await addLessonGroup?.({ grade, name: folderDraft });
                        setAddingGroup(false);
                        if (!created?.id) return;
                        setFolderDraft("");
                        setFolderGrade(null);
                        setSelectedGroupId(created.id);
                        setLessonForm((f) => ({ ...f, groupId: created.id }));
                      }}
                    >
                      <div className="flex gap-1">
                        <input
                          className="cn-input flex-1 min-w-0 px-2 py-1 text-xs"
                          placeholder="Бүлгийн нэр"
                          value={folderDraft}
                          onChange={(e) => setFolderDraft(e.target.value)}
                          maxLength={80}
                          autoFocus
                        />
                        <button
                          type="submit"
                          disabled={!folderDraft.trim() || addingGroup}
                          className="cn-btn-primary rounded-md px-2 py-1 text-xs font-medium disabled:opacity-40 shrink-0"
                          title="Бүлэг үүсгэх"
                        >
                          {addingGroup ? <Loader2 size={12} className="animate-spin" /> : <FolderPlus size={12} />}
                        </button>
                      </div>
                    </form>
                  ) : null}
                  {lessonGroups
                    .filter((item) => !item.parentId && !item.subjectId && item.grade === grade)
                    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "mn"))
                    .map((folder) => renderFolderBranch(folder, grade))}
                  {group.length === 0 ? (
                    <p className="text-xs px-1" style={{ color: "#94A3B8" }}>Хичээл алга</p>
                  ) : (
                    <div className="space-y-1">
                      {group.map((s) => {
                        const count = materialsForSubject(lessons, s, subjects).length;
                        const active = s.id === selectedSubjectId;
                        return (
                          <div key={s.id}>
                          <div
                            className="flex items-center gap-1 rounded-lg pr-1"
                            style={{
                              background: active ? "#EAEFF8" : "transparent",
                              border: "1px solid " + (active ? "#24478F" : "transparent"),
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSubjectId(s.id);
                                setSelectedGroupId(null);
                                setAddGrade(grade);
                                setLessonForm((f) => ({ ...f, subject: s.name, subjectId: s.id, grade: s.grade ?? null, groupId: null }));
                              }}
                              className="flex-1 min-w-0 text-left px-2.5 py-1.5"
                            >
                              <span className="block text-sm font-medium truncate" style={{ color: "#0F172A" }}>{s.name}</span>
                              <span className="block text-xs" style={{ color: "#64748B" }}>{count} материал</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSubject?.(s.id)}
                              className="w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0"
                              style={{ color: "#9A3324" }}
                              title="Устгах"
                            >
                              <X size={12} />
                            </button>
                          </div>
                          {renderGroupNav(s.id)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {subjects.some((s) => !s.grade) ? (
              <div>
                <div className="text-xs font-semibold mb-1.5" style={{ color: "#64748B" }}>Анги оноогоогүй</div>
                <div className="space-y-1">
                  {subjects.filter((s) => !s.grade).map((s) => {
                    const active = s.id === selectedSubjectId;
                    return (
                      <div
                        key={s.id}
                        className="rounded-lg px-2.5 py-1.5"
                        style={{
                          background: active ? "#EAEFF8" : "transparent",
                          border: "1px solid " + (active ? "#24478F" : "#E6EAF2"),
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubjectId(s.id);
                            setSelectedGroupId(null);
                            setLessonForm((f) => ({ ...f, subject: s.name, subjectId: s.id, grade: s.grade ?? null, groupId: null }));
                          }}
                          className="w-full text-left text-sm font-medium truncate"
                          style={{ color: "#0F172A" }}
                        >
                          {s.name}
                        </button>
                        <select
                          className="cn-select w-full mt-1 px-2 py-1 text-xs"
                          defaultValue=""
                          onChange={(e) => {
                            const grade = Number(e.target.value);
                            if (grade) updateSubjectGrade?.(s.id, grade);
                          }}
                        >
                          <option value="">Анги оноох</option>
                          {subjectGrades.map((grade) => (
                            <option key={grade} value={grade}>{grade}-р анги</option>
                          ))}
                        </select>
                        {renderGroupNav(s.id)}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </aside>

        <div className="space-y-3 min-w-0">
        <section className="cn-card rounded-2xl p-5">
          <div className="flex items-start gap-4 mb-4">
            <span
              className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center"
              style={{ background: typingFolder ? "#E7F3F1" : "#EAEFF8", color: typingFolder ? "#1F6B4A" : "#24478F" }}
            >
              {typingFolder ? <Keyboard size={20} /> : <Presentation size={20} />}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold" style={{ color: "#0F172A" }}>{typingFolder ? "Арван хурууны дасгал" : "Хичээлийн материал"}</h3>
              <p className="text-xs mt-0.5" style={{ color: "#64748B" }}>
                {typingFolder
                  ? activeGroup.name
                  : selectedSubject
                    ? `${selectedSubject.grade ? `${selectedSubject.grade}-р анги · ` : ""}${selectedSubject.name}${activeGroup ? ` · ${activeGroup.name}` : ""}`
                    : "Зүүн жагсаалтаас хичээл сонгоно"}
              </p>
            </div>
            {typingFolder ? (
              <button
                type="button"
                onClick={() => setTypingKeyboardVisible?.(!showTypingKeyboard)}
                className="cn-btn-secondary shrink-0 ml-auto rounded-md px-3 py-2 text-sm font-medium inline-flex items-center gap-1.5"
              >
                {showTypingKeyboard ? <EyeOff size={15} /> : <Eye size={15} />}
                {showTypingKeyboard ? "Гарын зураг нуух" : "Гарын зураг харуулах"}
              </button>
            ) : null}
          </div>
          {typingFolder ? (
            <>
              {typingTableMissing ? (
                <p className="text-xs mb-3" style={{ color: "#8A5A00" }}>
                  Засвар хадгалахын тулд Supabase SQL Editor-т supabase-typing-drills.sql-ийг Run хийнэ.
                </p>
              ) : null}
              {typingEditError ? <p className="text-xs mb-3" style={{ color: "#9A3324" }}>{typingEditError}</p> : null}
              <TypingEditor course={typingCourse} onSave={saveTypingDrill} onReset={resetTypingDrill} savingId={typingSavingId} />
            </>
          ) : selectedSubject ? (
            <>
          <form onSubmit={handleAddGroup} className="flex gap-2 mb-3">
            <input
              className="cn-input flex-1 min-w-0 px-3 py-2 text-sm"
              placeholder={activeGroup && !activeGroup.subjectId ? `${activeGroup.name} · дэд бүлэг` : "Бүлгийн нэр. Жишээ: 1-р бүлэг"}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={80}
            />
            <button
              type="submit"
              disabled={!groupName.trim() || addingGroup}
              className="cn-btn-secondary rounded-md px-3 py-2 text-sm font-medium disabled:opacity-40 shrink-0"
            >
              {addingGroup ? <Loader2 size={15} className="animate-spin" /> : (activeGroup && !activeGroup.subjectId ? "Дэд бүлэг нэмэх" : "Бүлэг нэмэх")}
            </button>
          </form>
          {lessonGroupsMissing ? (
            <p className="text-xs mb-3" style={{ color: "#8A5A00" }}>
              Бүлэг хадгалагдахын тулд Supabase SQL Editor-т supabase-lesson-groups.sql-ийг Run хийнэ.
            </p>
          ) : null}
          <select
            className="cn-select w-full px-3 py-2 text-sm mb-3"
            value={lessonForm.groupId && subjectGroups.some((group) => group.id === lessonForm.groupId) ? lessonForm.groupId : ""}
            onChange={(e) => {
              const groupId = e.target.value || null;
              setSelectedGroupId(groupId);
              setLessonForm((f) => ({ ...f, groupId }));
            }}
          >
            <option value="">Бүлэггүй материал</option>
            {subjectGroups.filter((group) => !group.parentId).map((group) => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
            {subjectGroups.filter((group) => group.parentId).map((group) => {
              const parent = subjectGroups.find((item) => item.id === group.parentId);
              return (
                <option key={group.id} value={group.id}>{parent ? `${parent.name} · ` : ""}{group.name}</option>
              );
            })}
          </select>
          <input
            className="cn-input w-full px-3 py-2 text-sm mb-3"
            placeholder="Хичээлийн гарчиг"
            value={lessonForm.title}
            onChange={(e) => setLessonForm((f) => ({ ...f, title: e.target.value }))}
          />
          <textarea
            className="cn-textarea w-full px-3 py-2 text-sm mb-3"
            rows={6}
            placeholder="Хичээлийн агуулга, тайлбар... (PowerPoint оруулбал хоосон байж болно)"
            value={lessonForm.content}
            onChange={(e) => setLessonForm((f) => ({ ...f, content: e.target.value }))}
          />
          <div className="mb-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                e.target.value = "";
                if (!file) return;
                if (!lessonPresentationMeta(file)) {
                  setFileError("Зөвхөн PowerPoint файл (.ppt, .pptx) оруулна.");
                  return;
                }
                if (file.size > LESSON_FILE_MAX) {
                  setFileError("Файлын хэмжээ 50MB-аас бага байх ёстой.");
                  return;
                }
                setFileError("");
                setLessonForm((f) => ({ ...f, file }));
              }}
            />
            {lessonForm.file ? (
              <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm" style={{ background: "#EAEFF8", color: "#24478F" }}>
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Presentation size={16} />
                  <span className="truncate">{lessonForm.file.name}</span>
                  <span className="text-xs shrink-0" style={{ color: "#64748B" }}>{formatFileSize(lessonForm.file.size)}</span>
                </span>
                <button type="button" onClick={() => { setFileError(""); setLessonForm((f) => ({ ...f, file: null })); }} style={{ color: "#9A3324" }} title="Файл хасах">
                  <Trash2 size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cn-btn-secondary rounded-md px-3 py-2 text-sm font-medium inline-flex items-center gap-1.5"
              >
                <Presentation size={15} /> PowerPoint оруулах
              </button>
            )}
            {fileError ? <p className="text-xs mt-2" style={{ color: "#9A3324" }}>{fileError}</p> : null}
            <p className="text-xs mt-2" style={{ color: "#64748B" }}>
              .ppt, .pptx, 50MB хүртэл. Слайдын загвар, зураг, текст PowerPoint дээрхтэйгээ адил харагдана. Товшоод гардаг хөдөлгөөн, шилжилт, видео, дуу тоглогдохгүй.
            </p>
          </div>
          <button
            onClick={addLesson}
            disabled={!canSave || lessonSaving}
            className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            {lessonSaving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            Материал хадгалах
          </button>
            </>
          ) : (
            <>
            <p className="text-sm mb-3" style={{ color: "#64748B" }}>
              Ангиа сонгоод заах хичээлийнхээ нэрийг бичээд Хичээл нэмэх дарна.
            </p>
            <form onSubmit={handleAddSubject} className="flex flex-col sm:flex-row gap-2">
              <select
                className="cn-select px-3 py-2 text-sm"
                value={addGrade}
                onChange={(e) => setAddGrade(Number(e.target.value))}
              >
                {subjectGrades.map((grade) => (
                  <option key={grade} value={grade}>{grade}-р анги</option>
                ))}
              </select>
              <input
                className="cn-input flex-1 px-3 py-2 text-sm"
                placeholder="Хичээлийн нэр. Жишээ: Физикт"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                maxLength={80}
              />
              <button
                type="submit"
                disabled={!subjectName.trim() || addingSubject}
                className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              >
                {addingSubject ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Хичээл нэмэх
              </button>
            </form>
            {subjectError ? <p className="text-xs mt-2" style={{ color: "#9A3324" }}>{subjectError}</p> : null}
            </>
          )}
        </section>

        {looseLessons.length > 0 ? (
          <section className="cn-card rounded-2xl p-5">
            <h3 className="font-semibold text-sm" style={{ color: "#0F172A" }}>Аль ангид хамаарах нь тодорхойгүй</h3>
            <p className="text-xs mt-1 mb-3" style={{ color: "#64748B" }}>
              Эдгээр материал хэд хэдэн ангид ижил нэртэй хичээлд таарч байна. Аль ангийн хичээлд үлдэхийг сонгоно.
            </p>
            <ul>
              {looseLessons.map((material) => (
                <li key={material.id} className="py-3 border-b last:border-b-0" style={{ borderColor: "#E6EAF2" }}>
                  <div className="text-sm font-medium">{material.title}</div>
                  <div className="text-xs mt-0.5 mb-2" style={{ color: "#64748B" }}>{material.subject}</div>
                  <select
                    className="cn-select w-full px-3 py-2 text-sm"
                    value=""
                    onChange={(e) => {
                      const subjectId = e.target.value;
                      if (subjectId) assignLessonSubject?.(material.id, subjectId);
                    }}
                  >
                    <option value="">Анги, хичээл сонгох</option>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.grade ? `${subject.grade}-р анги · ` : "Ангигүй · "}{subject.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {!typingFolder ? <section className="cn-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3 mb-1">
          <h3 className="font-semibold text-sm" style={{ color: "#0F172A" }}>Нэмэгдсэн материалууд</h3>
          <span className="text-xs font-medium tabular-nums" style={{ color: "#1F6B4A" }}>
            {activeGroup ? visibleLessons.filter((item) => item.groupId === activeGroup.id).length : visibleLessons.length}
          </span>
        </div>
        {!selectedSubject ? (
          <p className="text-sm py-3" style={{ color: "#64748B" }}>Зүүн жагсаалтаас хичээл сонгоно уу.</p>
        ) : shownGroups.length === 0 && ungroupedLessons.length === 0 ? (
          <p className="text-sm py-3" style={{ color: "#64748B" }}>Энэ хичээлд материал алга. Бүлэг нэмээд материалаа түүнд оруулна.</p>
        ) : (
          <div className="space-y-4">
            {shownGroups.map((group) => {
              const items = visibleLessons.filter((item) => item.groupId === group.id);
              return (
                <div key={group.id}>
                  <div className="flex items-center gap-2">
                    <input
                      key={`${group.id}:${group.name}`}
                      className="cn-input flex-1 min-w-0 px-2.5 py-1.5 text-sm font-medium"
                      defaultValue={group.name}
                      maxLength={80}
                      aria-label="Бүлгийн нэр"
                      onBlur={(e) => renameLessonGroup?.(group.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => deleteLessonGroup?.(group.id)}
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0"
                      style={{ background: "#FBE7E4", color: "#9A3324" }}
                      title="Бүлгийг устгана. Материал нь бүлэггүй үлдэнэ."
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-xs py-2" style={{ color: "#94A3B8" }}>Энэ бүлэгт материал алга.</p>
                  ) : (
                    <ul>{items.map((item) => renderMaterialRow(item))}</ul>
                  )}
                </div>
              );
            })}
            {ungroupedLessons.length > 0 ? (
              <div>
                {shownGroups.length > 0 ? (
                  <div className="text-xs font-semibold mb-1" style={{ color: "#64748B" }}>Бүлэггүй</div>
                ) : null}
                <ul>{ungroupedLessons.map((item) => renderMaterialRow(item))}</ul>
              </div>
            ) : null}
          </div>
        )}
      </section> : null}
        </div>
      </div>
    </div>
  );
}

function editorHtml(value) {
  const raw = String(value || "");
  if (!raw) return "";
  if (looksLikeRichHtml(raw)) return sanitizeRichHtml(raw);
  if (hasDollarFormula(raw)) return dollarsToFormulaHtml(raw);
  return escapeHtml(raw).replace(/\n/g, "<br>");
}

const RICH_TEXT_TOOLS = [
  { cmd: "bold", icon: Bold, title: "Тод" },
  { cmd: "italic", icon: Italic, title: "Налуу" },
  { cmd: "underline", icon: Underline, title: "Доогуур зураас" },
  { cmd: "superscript", icon: Superscript, title: "Дээд индекс" },
  { cmd: "subscript", icon: Subscript, title: "Доод индекс" },
  { cmd: "justifyLeft", icon: AlignLeft, title: "Зүүн зэрэгцүүлэх" },
  { cmd: "justifyCenter", icon: AlignCenter, title: "Голлуулах" },
  { cmd: "justifyRight", icon: AlignRight, title: "Баруун зэрэгцүүлэх" },
  { cmd: "justifyFull", icon: AlignJustify, title: "Хоёр тал тэгшлэх" },
  { cmd: "insertUnorderedList", icon: List, title: "Цэгтэй жагсаалт" },
  { cmd: "insertOrderedList", icon: ListOrdered, title: "Дугаартай жагсаалт" },
];

const FORMULA_TEMPLATES = [
  { label: "Бутархай", tex: "\\frac{a}{b}" },
  { label: "Зэрэг", tex: "x^{2}" },
  { label: "Индекс", tex: "x_{1}" },
  { label: "Язгуур", tex: "\\sqrt{x}" },
  { label: "Вектор", tex: "\\vec{F}" },
  { label: "Интеграл", tex: "\\int_{a}^{b}" },
  { label: "Нийлбэр", tex: "\\sum_{i=1}^{n}" },
  { label: "Хязгаар", tex: "\\lim_{x \\to 0}" },
];

const FORMULA_SYMBOLS = ["+", "−", "×", "÷", "=", "≠", "≈", "≤", "≥", "±", "√", "∑", "∫", "∞", "π", "α", "β", "γ", "θ", "λ", "μ", "Δ", "Ω", "°", "·"];

const FORMULA_EXAMPLES = [
  { label: "F = ma", tex: "F = ma" },
  { label: "v = s/t", tex: "v = \\frac{s}{t}" },
  { label: "E = mc²", tex: "E = mc^{2}" },
  { label: "p = mv", tex: "p = mv" },
  { label: "U = IR", tex: "U = IR" },
  { label: "W = Fs", tex: "W = Fs" },
];

function FormulaDialog({ onClose, onInsert }) {
  const [tex, setTex] = useState("\\frac{a}{b}");
  const [display, setDisplay] = useState(false);
  const preview = renderKatex(tex || "\\,", display);

  function addPiece(piece) {
    setTex((prev) => `${prev}${piece}`);
  }

  return (
    <div className="cn-formula-panel">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="text-xs font-semibold" style={{ color: "#24478F" }}>Математик, физикийн томьёо</div>
        <button type="button" className="text-xs underline" style={{ color: "#64748B" }} onClick={onClose}>Хаах</button>
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        {FORMULA_TEMPLATES.map((item) => (
          <button key={item.label} type="button" className="cn-formula-chip" onClick={() => setTex(item.tex)}>{item.label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        {FORMULA_EXAMPLES.map((item) => (
          <button key={item.label} type="button" className="cn-formula-chip" onClick={() => setTex(item.tex)}>{item.label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        {FORMULA_SYMBOLS.map((sym) => (
          <button key={sym} type="button" className="cn-formula-chip" onClick={() => addPiece(sym)}>{sym}</button>
        ))}
      </div>
      <textarea
        className="cn-textarea w-full px-3 py-2 text-sm mb-2"
        rows={2}
        value={tex}
        onChange={(e) => setTex(e.target.value)}
        placeholder="Жишээ: \\frac{1}{2}mv^{2}"
      />
      <div className="rounded-md px-3 py-2 mb-2 min-h-[2.5rem]" style={{ background: "#FFFFFF", border: "1px solid #E6EAF2" }} dangerouslySetInnerHTML={{ __html: preview }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs" style={{ color: "#64748B" }}>
          <input type="checkbox" checked={display} onChange={(e) => setDisplay(e.target.checked)} />
          Тусдаа мөрөнд голлуулах
        </label>
        <button
          type="button"
          className="cn-btn-primary rounded-md px-3 py-1.5 text-xs font-medium"
          onClick={() => {
            const next = safeTex(tex);
            if (next) onInsert(next, display);
          }}
        >
          Оруулах
        </button>
      </div>
    </div>
  );
}

function RichHtml({ html, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    renderFormulasIn(ref.current);
  }, [html]);
  return <div ref={ref} className={"cn-rich " + className} dangerouslySetInnerHTML={{ __html: html }} />;
}

function MathText({ text, className = "" }) {
  const raw = String(text || "");
  if (!raw) return null;
  if (looksLikeRichHtml(raw)) return <RichHtml html={sanitizeRichHtml(raw)} className={className} />;
  if (hasDollarFormula(raw)) return <RichHtml html={dollarsToFormulaHtml(raw)} className={className} />;
  return <span className={className} style={{ whiteSpace: "pre-wrap" }}>{raw}</span>;
}

function RichTextView({ html, className = "" }) {
  const raw = String(html || "");
  if (!plainTextFromHtml(raw) && !hasDollarFormula(raw)) return null;
  return <MathText text={raw} className={className} />;
}

function convertDollarNodes(root) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    if (node.parentElement?.closest(".cn-formula")) return;
    if (!hasDollarFormula(node.nodeValue || "")) return;
    const wrap = document.createElement("span");
    wrap.innerHTML = dollarsToFormulaHtml(node.nodeValue);
    node.replaceWith(...wrap.childNodes);
  });
}

function RichTextEditor({ value, onChange, placeholder, compact }) {
  const ref = useRef(null);
  const emitted = useRef(value || "");
  const [blank, setBlank] = useState(() => !plainTextFromHtml(value) && !hasDollarFormula(value));
  const [active, setActive] = useState({});
  const [formulaOpen, setFormulaOpen] = useState(false);

  function paint(next) {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = editorHtml(next);
    renderFormulasIn(el);
    emitted.current = next || "";
    setBlank(!plainTextFromHtml(next) && !hasDollarFormula(next));
  }

  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.ready === "1") return;
    el.dataset.ready = "1";
    paint(value);
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.ready !== "1") return;
    if (value === emitted.current) return;
    if (document.activeElement === el) return;
    paint(value);
  }, [value]);

  function refreshState() {
    const next = {};
    RICH_TEXT_TOOLS.forEach((tool) => {
      try {
        next[tool.cmd] = document.queryCommandState(tool.cmd);
      } catch {
        next[tool.cmd] = false;
      }
    });
    setActive(next);
  }

  function emit() {
    const el = ref.current;
    if (!el) return;
    const html = sanitizeRichHtml(el.innerHTML);
    const stored = plainTextFromHtml(html) || hasDollarFormula(html) ? html : "";
    emitted.current = stored;
    setBlank(!stored);
    onChange(stored);
    refreshState();
  }

  function run(command) {
    ref.current?.focus();
    document.execCommand(command, false, null);
    emit();
  }

  function insertFormula(tex, display) {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const html = `<span class="cn-formula" data-tex="${escapeHtml(tex)}" data-display="${display ? "1" : "0"}" contenteditable="false">${escapeHtml(tex)}</span>&nbsp;`;
    document.execCommand("insertHTML", false, html);
    renderFormulasIn(el);
    setFormulaOpen(false);
    emit();
  }

  function onPaste(e) {
    e.preventDefault();
    const html = e.clipboardData?.getData("text/html") || "";
    const text = e.clipboardData?.getData("text/plain") || "";
    if (html && looksLikeRichHtml(html)) {
      document.execCommand("insertHTML", false, sanitizeRichHtml(html));
    } else if (hasDollarFormula(text)) {
      document.execCommand("insertHTML", false, dollarsToFormulaHtml(text));
    } else {
      document.execCommand("insertText", false, text);
    }
    renderFormulasIn(ref.current);
    emit();
  }

  function onBlur() {
    const el = ref.current;
    if (!el) return;
    convertDollarNodes(el);
    renderFormulasIn(el);
    emit();
  }

  return (
    <div className={"cn-rich-box rounded-[10px]" + (compact ? "" : " mb-2")} style={{ border: "1px solid #D5DCE8", background: "#FFFFFF" }}>
      <div className="flex flex-wrap items-center gap-0.5 px-1.5 py-1" style={{ borderBottom: "1px solid #E6EAF2", background: "#F8FAFC" }}>
        {RICH_TEXT_TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.cmd}
              type="button"
              title={tool.title}
              className={"cn-rich-tool" + (active[tool.cmd] ? " active" : "")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(tool.cmd)}
            >
              <Icon size={14} />
            </button>
          );
        })}
        <button
          type="button"
          title="Томьёо оруулах"
          className={"cn-rich-tool" + (formulaOpen ? " active" : "")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setFormulaOpen((v) => !v)}
        >
          <Sigma size={14} />
        </button>
        <span className="mx-1 h-4 w-px" style={{ background: "#D5DCE8" }} />
        <button type="button" title="Буцаах" className="cn-rich-tool" onMouseDown={(e) => e.preventDefault()} onClick={() => run("undo")}>
          <Undo2 size={14} />
        </button>
        <button type="button" title="Дахих" className="cn-rich-tool" onMouseDown={(e) => e.preventDefault()} onClick={() => run("redo")}>
          <Redo2 size={14} />
        </button>
      </div>
      {formulaOpen ? <FormulaDialog onClose={() => setFormulaOpen(false)} onInsert={insertFormula} /> : null}
      <div className="relative">
        {blank ? (
          <div className="pointer-events-none absolute left-3 top-2 text-sm" style={{ color: "#94A3B8" }}>
            {placeholder}
          </div>
        ) : null}
        <div
          ref={ref}
          className={"cn-rich cn-rich-editor" + (compact ? " compact" : "")}
          contentEditable
          role="textbox"
          aria-multiline="true"
          suppressContentEditableWarning
          onInput={emit}
          onPaste={onPaste}
          onBlur={onBlur}
          onKeyUp={refreshState}
          onMouseUp={refreshState}
          onFocus={refreshState}
        />
      </div>
    </div>
  );
}

function QuizImageField({ imageUrl, onUploaded, onClear, uploadFn, compact }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className={compact ? "mt-1" : "mb-2"}>
      {imageUrl ? (
        <div className="relative inline-block mb-1 max-w-full">
          <ZoomableImage
            src={imageUrl}
            className={"rounded-md object-contain border " + (compact ? "max-h-24" : "max-h-44")}
            style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }}
          />
          <button
            type="button"
            onClick={onClear}
            className="absolute top-1 right-1 rounded p-1 z-10"
            style={{ background: "#FBE7E4", color: "#9A3324" }}
            title="Зураг хасах"
          >
            <Trash2 size={12} />
          </button>
        </div>
      ) : null}
      <div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="cn-btn-secondary rounded-md px-2 py-1 text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : <ImageIcon size={12} />}
          {imageUrl ? "Зураг солих" : "Зураг нэмэх"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            const url = await uploadFn(file);
            setBusy(false);
            if (url) onUploaded(url);
          }}
        />
      </div>
    </div>
  );
}

function QuizBuilder({
  setTab,
  quizForm,
  setQuizForm,
  updateQuestion,
  updateQuestionType,
  toggleQuestionCorrect,
  updateOpenAnswer,
  addOpenAnswer,
  removeOpenAnswer,
  updatePairSide,
  addPair,
  removePair,
  updateOrderItem,
  addOrderItem,
  removeOrderItem,
  updateOption,
  updateOptionImage,
  uploadQuizImage,
  addQuestionToForm,
  removeQuestionFromForm,
  saveQuiz,
  editingQuizId,
  startEditQuiz,
  resetQuizForm,
  quizEditorOpen = false,
  setQuizEditorOpen,
  quizzes,
  deleteQuiz,
  setQuizOpen,
  quizFormValid,
  quizFormMissingHints = [],
  classes = [],
  subjects = [],
  teacherHeaderTitle = "",
}) {
  const fileRef = useRef(null);
  const subjectOptions = quizSubjectNames(teacherHeaderTitle, subjects);
  const onlineQuizzes = (quizzes || []).filter((q) => !q.isPaper);
  const showForm = Boolean(quizEditorOpen);
  const setShowForm = (open) => setQuizEditorOpen?.(Boolean(open));
  const [importMsg, setImportMsg] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const isEditing = Boolean(editingQuizId);

  function openCreateForm() {
    resetQuizForm?.();
    setImportMsg("");
    setShowForm(true);
  }

  function openEditForm(quiz) {
    startEditQuiz?.(quiz);
    setImportMsg("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleQuizFile(file) {
    if (!file) return;
    setImportLoading(true);
    setImportMsg("");
    try {
      const { parsed } = await readQuizFromFile(file, subjectOptions);
      if (!parsed.questions.length) {
        setImportMsg("Асуулт олдсонгүй. Загварын форматыг шалгана уу (1. Асуулт / А) Б) В) Г) / Зөв: Б / Оноо: 1).");
        setImportLoading(false);
        return;
      }
      const normalized = parsed.questions.map(normalizeQuestion);
      const incomplete = normalized.filter((q) => !questionHasContent(q) || !questionAnswersValid(q)).length;
      setQuizForm((f) => ({
        title: parsed.title || f.title,
        subject: parsed.subject || f.subject,
        durationMinutes: f.durationMinutes || 30,
        classId: f.classId,
        grade: f.grade,
        forGrade: f.forGrade,
        questions: normalized,
      }));
      setShowForm(true);
      setImportMsg(
        incomplete
          ? `${normalized.length} асуулт орууллаа. ${incomplete} асуултад мэдээлэл дутуу байна — засаад хадгална уу.`
          : `${normalized.length} асуулт амжилттай орууллаа. Шаардлагатай бол засаад хадгална уу.`
      );
    } catch {
      setImportMsg("Файл уншихад алдаа гарлаа. .pdf эсвэл .txt формат ашиглана уу.");
    }
    setImportLoading(false);
  }

  async function handleSaveQuiz() {
    if (!quizFormValid || saving) return;
    setSaving(true);
    const ok = await saveQuiz();
    setSaving(false);
    if (ok) {
      setShowForm(false);
      setImportMsg("");
    }
  }

  function closeForm() {
    setShowForm(false);
    setImportMsg("");
    resetQuizForm?.();
  }

  return (
    <div>
      <BackRow onBack={() => setTab("home")} title="Шалгалтууд" />

      {!showForm ? (
        <div className="mb-5">
          <button
            type="button"
            onClick={openCreateForm}
            className="cn-btn-primary rounded-md px-4 py-2.5 text-sm font-medium inline-flex items-center gap-1.5"
          >
            <Plus size={16} /> Шалгалт үүсгэх
          </button>
        </div>
      ) : (
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="cn-hand text-2xl" style={{ color: "#24478F" }}>
                {isEditing ? "Шалгалт засах" : "Шалгалт үүсгэх"}
              </h3>
              {isEditing ? (
                <p className="text-xs mt-1" style={{ color: "#64748B" }}>
                  Гарчиг, анги, хугацаа, асуулт, хариултыг засаад «Өөрчлөлт хадгалах» дарна уу. Нээлттэй/хаалттай төлөв хэвээр үлдэнэ.
                </p>
              ) : null}
            </div>
            <button type="button" onClick={closeForm} className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs">
              Болих
            </button>
          </div>

          <div className="cn-card rounded-xl p-5 mb-4" style={{ borderStyle: "dashed" }}>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <FileText size={18} color="#24478F" />
              <span className="text-sm font-semibold" style={{ color: "#24478F" }}>PDF / текстээс оруулах</span>
            </div>
            <p className="text-xs mb-3" style={{ color: "#64748B" }}>
              Тогтмол форматтай .pdf эсвэл .txt файл. Асуулт бүрт «Оноо: 2» гэж бичиж болно. Загвар татаж аваад Word/PDF болгож болно.
            </p>
            <pre className="text-xs mb-3 p-2 rounded overflow-x-auto" style={{ background: "#FFFFFF", color: "#64748B", border: "1px solid #E6EAF2" }}>
{`Гарчиг: Жишээ шалгалт
Хичээл: Математик

1. Асуултын текст?
А) Сонголт 1
Б) Сонголт 2
В) Сонголт 3
Г) Сонголт 4
Зөв: Б
Оноо: 1`}
            </pre>
            <div className="flex flex-wrap gap-2">
              <a
                href="/quiz-zagvar.txt"
                download
                className="cn-btn-secondary rounded-md px-3 py-2 text-xs font-medium flex items-center gap-1.5"
              >
                <Download size={14} /> Загвар татах
              </a>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={importLoading}
                className="cn-btn-primary rounded-md px-3 py-2 text-xs font-medium disabled:opacity-40 flex items-center gap-1.5"
              >
                {importLoading ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                Файл сонгох
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.txt,text/plain,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) handleQuizFile(file);
                }}
              />
            </div>
            {importMsg && (
              <p
                className="text-xs mt-3"
                style={{ color: importMsg.includes("олдсонгүй") || importMsg.includes("алдаа") ? "#9A3324" : "#2F6F4E" }}
              >
                {importMsg}
              </p>
            )}
          </div>

          <div className="cn-card rounded-xl p-5">
            <input
              className="cn-input w-full px-3 py-2 text-sm mb-3"
              placeholder="Шалгалтын гарчиг"
              value={quizForm.title}
              onChange={(e) => setQuizForm((f) => ({ ...f, title: e.target.value }))}
            />
            <SubjectSelect
              options={subjectOptions}
              value={quizForm.subject}
              onChange={(subject) => setQuizForm((f) => ({ ...f, subject }))}
            />
            {subjectOptions.length === 0 ? (
              <p className="text-xs mb-3" style={{ color: "#9A3324" }}>
                Шалгалтад судлагдахуун сонгохын тулд эхлээд{" "}
                <button type="button" className="underline" onClick={() => setTab("header")}>багшийн мэдээлэл</button>
                {" "}хэсэгт судлагдахуун нэмнэ үү.
              </p>
            ) : null}
            <div className="mb-4">
              <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>
                Харагдах анги / түвшин
              </label>
              {classes.length > 0 ? (
                <>
                  <select
                    className="cn-select w-full px-3 py-2 text-sm"
                    value={quizForm.classId}
                    onChange={(e) => {
                      const classId = e.target.value;
                      const cls = classes.find((c) => c.id === classId);
                      setQuizForm((f) => ({
                        ...f,
                        classId,
                        grade: cls?.grade ?? "",
                      }));
                    }}
                  >
                    <option value="">Анги сонгоно уу</option>
                    {sortClasses(classes).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} анги — {c.grade}-р түвшин
                      </option>
                    ))}
                  </select>
                  {quizForm.classId ? (
                    <label className="mt-2 flex items-start gap-2 text-xs" style={{ color: "#64748B" }}>
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={Boolean(quizForm.forGrade)}
                        onChange={(e) => setQuizForm((f) => ({ ...f, forGrade: e.target.checked }))}
                      />
                      <span>
                        Ижил түвшний бүх бүлэгт харуулах
                        {quizForm.grade ? ` (${quizForm.grade}-р анги)` : ""}
                      </span>
                    </label>
                  ) : null}
                  <p className="text-xs mt-1.5" style={{ color: "#64748B" }}>
                    {quizForm.classId && quizForm.forGrade
                      ? `${quizForm.grade}-р ангийн бүх сурагчид харна.`
                      : quizForm.classId
                        ? "Зөвхөн сонгосон ангийн сурагчид харна."
                        : "Шалгалт аль ангид харагдахыг сонгоно."}
                  </p>
                </>
              ) : (
                <>
                  <select
                    className="cn-select w-full px-3 py-2 text-sm"
                    value={quizForm.grade}
                    onChange={(e) => setQuizForm((f) => ({ ...f, grade: e.target.value ? Number(e.target.value) : "", classId: "" }))}
                  >
                    <option value="">Түвшин сонгоно уу</option>
                    {GRADES.map((g) => (
                      <option key={g} value={g}>{g}-р анги</option>
                    ))}
                  </select>
                  <p className="text-xs mt-1.5" style={{ color: "#64748B" }}>
                    Анги бүртгээгүй тул түвшингээр харуулна. Эхлээд «Анги үүсгэх» хэсэгт анги нэмэхийг зөвлөе.
                  </p>
                </>
              )}
            </div>
            <div className="mb-4">
              <label className="text-sm font-medium block mb-1" style={{ color: "#0F172A" }}>
                Шалгалтын хугацаа (минут)
              </label>
              <div className="flex items-center gap-2">
                <Clock size={16} color="#24478F" />
                <input
                  type="number"
                  min={1}
                  max={300}
                  className="cn-input w-32 px-3 py-2 text-sm"
                  value={quizForm.durationMinutes}
                  onChange={(e) => setQuizForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))}
                />
                <span className="text-xs" style={{ color: "#64748B" }}>Сурагчийн дэлгэцэн дээр цаг харагдана</span>
              </div>
            </div>

            <div className="space-y-4">
              {quizForm.questions.map((q, qi) => {
                const nq = normalizeQuestion(q);
                return (
                  <div key={qi} className="rounded-lg p-3" style={{ background: "#FFFFFF", border: "1px dashed #D5DCE8" }}>
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <span className="text-xs font-semibold" style={{ color: "#24478F" }}>Асуулт {qi + 1}</span>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs shrink-0" style={{ color: "#64748B" }}>
                          Оноо
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            step={1}
                            className="cn-input w-16 px-2 py-1 text-sm"
                            value={q.points === "" || q.points === null ? "" : (q.points ?? nq.points)}
                            onChange={(e) => {
                              const v = e.target.value;
                              updateQuestion(qi, "points", v === "" ? "" : Number(v));
                            }}
                          />
                        </label>
                        <button onClick={() => removeQuestionFromForm(qi)} disabled={quizForm.questions.length <= 1} style={{ color: "#9A3324" }} className="disabled:opacity-30">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <RichTextEditor
                      value={nq.text}
                      placeholder="Асуултын текст. Томьёог Σ товчоор оруулна. Enter — шинэ мөр."
                      onChange={(html) => updateQuestion(qi, "text", html)}
                    />
                    <QuizImageField
                      imageUrl={nq.imageUrl}
                      uploadFn={uploadQuizImage}
                      onUploaded={(url) => updateQuestion(qi, "imageUrl", url)}
                      onClear={() => updateQuestion(qi, "imageUrl", "")}
                    />
                    <div className="mt-2 mb-2">
                      <label className="text-xs font-medium block mb-1" style={{ color: "#64748B" }}>Хариултын төрөл</label>
                      <select
                        className="cn-select w-full px-3 py-2 text-sm"
                        value={nq.type}
                        onChange={(e) => updateQuestionType(qi, e.target.value)}
                      >
                        {QUESTION_TYPES.map((item) => (
                          <option key={item.id} value={item.id}>{item.label}</option>
                        ))}
                      </select>
                    </div>
                    {nq.type === "boolean" ? (
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        {["Үнэн", "Худал"].map((label, oi) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => toggleQuestionCorrect(qi, oi)}
                            className="rounded-md px-3 py-2 text-sm font-medium"
                            style={{
                              border: "1.5px solid " + (nq.correct === oi ? "#2F6F4E" : "#D5DCE8"),
                              background: nq.correct === oi ? "#E4F0E9" : "#FFFFFF",
                              color: nq.correct === oi ? "#2F6F4E" : "#334155",
                            }}
                          >
                            {label}{nq.correct === oi ? " · зөв" : ""}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {nq.type === "open" ? (
                      <div className="mt-2 space-y-2">
                        <p className="text-xs" style={{ color: "#64748B" }}>
                          Сурагчийн бичсэн хариулт эдгээрийн аль нэгтэй таарвал зөв гэж тооцно. Том, жижиг үсэг ялгахгүй.
                        </p>
                        {(nq.answers.length ? nq.answers : [""]).map((answer, ai) => (
                          <div key={ai} className="flex items-center gap-2">
                            <input
                              className="cn-input flex-1 px-3 py-2 text-sm"
                              placeholder="Зөв хариулт"
                              value={answer}
                              onChange={(e) => updateOpenAnswer(qi, ai, e.target.value)}
                            />
                            <button type="button" onClick={() => removeOpenAnswer(qi, ai)} style={{ color: "#9A3324" }} title="Хасах">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                        <button type="button" onClick={() => addOpenAnswer(qi)} className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs">
                          Өөр зөв хувилбар нэмэх
                        </button>
                      </div>
                    ) : null}
                    {nq.type === "match" ? (
                      <div className="mt-2 space-y-3">
                        <p className="text-xs" style={{ color: "#64748B" }}>
                          Зүүн талын мөр бүрт баруун талын зөв харгалзах утгыг бичнэ. Сурагчид баруун тал холилдож харагдана.
                        </p>
                        {nq.pairs.map((pair, pi) => (
                          <div key={pi} className="rounded-md p-2" style={{ border: "1px solid #E6EAF2" }}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-semibold" style={{ color: "#24478F" }}>Хос {pi + 1}</span>
                              <button type="button" onClick={() => removePair(qi, pi)} disabled={nq.pairs.length <= 2} className="disabled:opacity-30" style={{ color: "#9A3324" }}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                            <div className="grid sm:grid-cols-2 gap-2">
                              <div>
                                <div className="text-xs mb-1" style={{ color: "#64748B" }}>Зүүн</div>
                                <RichTextEditor compact value={pair.left.text} placeholder="Зүүн тал" onChange={(html) => updatePairSide(qi, pi, "left", "text", html)} />
                                <QuizImageField compact imageUrl={pair.left.imageUrl} uploadFn={uploadQuizImage} onUploaded={(url) => updatePairSide(qi, pi, "left", "imageUrl", url)} onClear={() => updatePairSide(qi, pi, "left", "imageUrl", "")} />
                              </div>
                              <div>
                                <div className="text-xs mb-1" style={{ color: "#64748B" }}>Баруун</div>
                                <RichTextEditor compact value={pair.right.text} placeholder="Баруун тал" onChange={(html) => updatePairSide(qi, pi, "right", "text", html)} />
                                <QuizImageField compact imageUrl={pair.right.imageUrl} uploadFn={uploadQuizImage} onUploaded={(url) => updatePairSide(qi, pi, "right", "imageUrl", url)} onClear={() => updatePairSide(qi, pi, "right", "imageUrl", "")} />
                              </div>
                            </div>
                          </div>
                        ))}
                        <button type="button" onClick={() => addPair(qi)} disabled={nq.pairs.length >= 6} className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs disabled:opacity-40">
                          Хос нэмэх
                        </button>
                      </div>
                    ) : null}
                    {nq.type === "order" ? (
                      <div className="mt-2 space-y-3">
                        <p className="text-xs" style={{ color: "#64748B" }}>
                          Мөрүүдийг дээрээс доош зөв дарааллаар бичнэ. Сурагчид энэ дараалал холилдож харагдана.
                        </p>
                        {nq.items.map((item, ii) => (
                          <div key={ii} className="rounded-md p-2" style={{ border: "1px solid #E6EAF2" }}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-semibold" style={{ color: "#24478F" }}>{ii + 1}-р байр</span>
                              <button type="button" onClick={() => removeOrderItem(qi, ii)} disabled={nq.items.length <= 2} className="disabled:opacity-30" style={{ color: "#9A3324" }}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                            <RichTextEditor compact value={item.text} placeholder={`${ii + 1}-р байрны утга`} onChange={(html) => updateOrderItem(qi, ii, "text", html)} />
                            <QuizImageField compact imageUrl={item.imageUrl} uploadFn={uploadQuizImage} onUploaded={(url) => updateOrderItem(qi, ii, "imageUrl", url)} onClear={() => updateOrderItem(qi, ii, "imageUrl", "")} />
                          </div>
                        ))}
                        <button type="button" onClick={() => addOrderItem(qi)} disabled={nq.items.length >= 6} className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs disabled:opacity-40">
                          Мөр нэмэх
                        </button>
                      </div>
                    ) : null}
                    {nq.type === "single" || nq.type === "multi" ? (
                    <div className="grid sm:grid-cols-2 gap-3 mt-2">
                      {nq.options.map((opt, oi) => {
                        const marked = nq.type === "multi" ? nq.corrects.includes(oi) : nq.correct === oi;
                        return (
                        <div key={oi} className="rounded-md p-2" style={{ border: "1px solid #E6EAF2" }}>
                          <div className="flex items-center gap-2 mb-1">
                            <button
                              onClick={() => toggleQuestionCorrect(qi, oi)}
                              title={nq.type === "multi" ? "Зөв хариултад нэмэх эсвэл хасах" : "Зөв хариулт болгох"}
                              className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold"
                              style={{
                                border: "1.5px solid " + (marked ? "#2F6F4E" : "#D5DCE8"),
                                background: marked ? "#E4F0E9" : "#FFFFFF",
                                color: marked ? "#2F6F4E" : "#64748B",
                              }}
                            >
                              {LETTERS[oi]}
                            </button>
                            <span className="text-xs font-semibold" style={{ color: marked ? "#2F6F4E" : "#64748B" }}>
                              Сонголт {LETTERS[oi]}{marked ? " · зөв" : ""}
                            </span>
                          </div>
                          <RichTextEditor
                            compact
                            value={opt.text}
                            placeholder={`Сонголт ${LETTERS[oi]}. Томьёог Σ товчоор оруулна.`}
                            onChange={(html) => updateOption(qi, oi, html)}
                          />
                          <QuizImageField
                            compact
                            imageUrl={opt.imageUrl}
                            uploadFn={uploadQuizImage}
                            onUploaded={(url) => updateOptionImage(qi, oi, url)}
                            onClear={() => updateOptionImage(qi, oi, "")}
                          />
                        </div>
                        );
                      })}
                    </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <div className="text-xs mb-3" style={{ color: "#64748B" }}>
                Нийт оноо: <span className="font-semibold" style={{ color: "#24478F" }}>{quizTotalPoints(quizForm.questions)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={addQuestionToForm} className="cn-btn-secondary rounded-md px-3 py-1.5 text-sm flex items-center gap-1.5">
                  <Plus size={14} /> Асуулт нэмэх
                </button>
                <button
                  onClick={handleSaveQuiz}
                  disabled={!quizFormValid || saving}
                  className="cn-btn-primary rounded-md px-4 py-1.5 text-sm font-medium disabled:opacity-40 flex items-center gap-1.5"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : null}
                  {isEditing ? "Өөрчлөлт хадгалах" : "Шалгалт хадгалах"}
                </button>
                <button type="button" onClick={closeForm} className="text-xs underline" style={{ color: "#64748B" }}>
                  Болих
                </button>
              </div>
              {!quizFormValid && (
                <div className="mt-3 text-xs rounded-md px-3 py-2" style={{ background: "#FFF6E8", color: "#8A5A00", border: "1px solid #F0D9A8" }}>
                  <div className="font-semibold mb-1">Хадгалах товч идэвхжихэд дараахыг бөглөнө:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {(quizFormMissingHints.length ? quizFormMissingHints : ["Формын мэдээллийг шалгана уу"]).slice(0, 8).map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                    {quizFormMissingHints.length > 8 ? <li>… болон бусад</li> : null}
                  </ul>
                  <p className="mt-2" style={{ color: "#64748B" }}>
                    Нэг болон олон хариулттай асуултад А, Б, В, Г сонголт бөглөнө. Харгалзуулахад хос бүрийн хоёр талыг, эрэмбэлэхэд мөрүүдийг зөв дарааллаар бичнэ. Асуулт бүрт оноо өгнө.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <h3 className="text-sm font-semibold mb-3" style={{ color: "#64748B" }}>Шалгалтын жагсаалт ({onlineQuizzes.length})</h3>
      {onlineQuizzes.length === 0 ? (
        <EmptyState text="Одоогоор шалгалт үүсгээгүй байна." />
      ) : (
        <div className="flex flex-col gap-3">
          {onlineQuizzes.map((q) => (
            <div key={q.id} className="cn-card rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="cn-tag mr-2">{q.subject}</span>
                <span className="text-sm font-medium">{q.title}</span>
                <div className="text-xs mt-1.5 flex flex-wrap gap-x-3 gap-y-1" style={{ color: "#64748B" }}>
                  <span>{quizAudienceLabel(q, classes)}</span>
                  <span>{q.questions.length} асуулт</span>
                  <span>{quizTotalPoints(q.questions)} оноо</span>
                  <span className="inline-flex items-center gap-1"><Clock size={12} /> {q.durationMinutes} мин</span>
                  <span style={{ color: q.isOpen ? "#2F6F4E" : "#9A3324" }}>
                    {q.isOpen ? "Нээлттэй (сурагч өгч болно)" : "Хаалттай"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditForm(q)}
                  className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-1.5"
                  title="Шалгалт засах"
                >
                  <PencilLine size={13} /> Засах
                </button>
                <button
                  type="button"
                  onClick={() => setQuizOpen?.(q.id, !q.isOpen)}
                  className={"rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 " + (q.isOpen ? "cn-btn-secondary" : "cn-btn-primary")}
                  title={q.isOpen ? "Шалгалт хаах" : "Шалгалт эхлүүлэх"}
                >
                  {q.isOpen ? <Lock size={13} /> : <Unlock size={13} />}
                  {q.isOpen ? "Хаах" : "Эхлүүлэх"}
                </button>
                <button onClick={() => deleteQuiz(q.id)} style={{ color: "#9A3324" }}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AttemptBreakdown({ details }) {
  if (!details?.length) {
    return (
      <p className="text-xs px-3 py-2" style={{ color: "#64748B" }}>
        Энэ оролдлогод асуулт бүрийн онооны задаргаа байхгүй. Шинээр өгсөн шалгалтад харагдана. Хэрэв шинэ шалгалт ч задаргаагүй бол Supabase SQL Editor-т supabase-attempt-details.sql-ийг Run хийнэ үү.
      </p>
    );
  }
  return (
    <div className="px-3 py-3 space-y-2">
      {details.map((d, i) => {
        const color = d.unanswered ? "#8A5A00" : d.isCorrect ? "#2F6F4E" : "#9A3324";
        const bg = d.unanswered ? "#FFF6E8" : d.isCorrect ? "#E4F0E9" : "#FBE7E4";
        const num = typeof d.originalIndex === "number" && d.originalIndex < 1000 ? d.originalIndex + 1 : i + 1;
        return (
          <div key={`${d.originalIndex ?? i}-${i}`} className="rounded-md p-3" style={{ background: "#FFFFFF", border: "1px solid #E6EAF2" }}>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
              <div className="text-sm font-medium min-w-0 flex items-start gap-1.5">
                <span className="shrink-0">{num}.</span>
                <div className="min-w-0 flex-1">
                  {d.text ? <RichTextView html={d.text} /> : (d.imageUrl ? "Зургийг харна уу" : "Асуулт")}
                </div>
              </div>
              <span
                className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded inline-flex items-center gap-1"
                style={{ background: bg, color }}
              >
                {d.unanswered ? <XCircle size={12} /> : d.isCorrect ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                {d.earned}/{d.points} оноо
              </span>
            </div>
            {d.imageUrl ? (
              <div className="mb-2">
                <ZoomableImage
                  src={d.imageUrl}
                  className="max-h-28 rounded object-contain border"
                  style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }}
                />
              </div>
            ) : null}
            <div className="text-xs space-y-2" style={{ color: "#64748B" }}>
              <div>
                Сонгосон:{" "}
                {d.unanswered ? (
                  <span style={{ color: "#8A5A00" }}>Хариулаагүй</span>
                ) : (
                  <span style={{ color }}>
                    {d.chosenLabel ? `${d.chosenLabel}) ` : ""}
                    {d.chosenText ? <MathText text={d.chosenText} /> : (d.chosenImageUrl ? "Зураг" : "—")}
                  </span>
                )}
                {d.chosenImageUrl ? (
                  <div className="mt-1">
                    <ZoomableImage
                      src={d.chosenImageUrl}
                      className="max-h-24 rounded object-contain border"
                      style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }}
                    />
                  </div>
                ) : null}
              </div>
              <div>
                Зөв хариулт:{" "}
                <span style={{ color: "#2F6F4E" }}>
                  {d.correctLabel ? `${d.correctLabel}) ` : ""}
                    {d.correctText ? <MathText text={d.correctText} /> : (d.correctImageUrl ? "Зураг" : "—")}
                </span>
                {d.correctImageUrl ? (
                  <div className="mt-1">
                    <ZoomableImage
                      src={d.correctImageUrl}
                      className="max-h-24 rounded object-contain border"
                      style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function QuizAnalysisView({ group, openKey, setOpenKey, students = [], retakeGrants = [], grantQuizRetake, onEditPaper, onDeletePaper }) {
  const cols = group.columns;
  const n = group.rows.length;
  const combined = Boolean(group.combined);
  const paper = isPaperQuiz(group.quiz) || Boolean(group.paper);
  const [grantBusy, setGrantBusy] = useState(null);
  const quizId = group.quizId && !String(group.quizId).startsWith("title:") ? group.quizId : null;
  const colPossible = cols.map((c) => c.points * n);
  const colEarned = cols.map((c, ci) =>
    group.rows.reduce((s, a) => s + (Number(earnedByQuestionForGroup(a, cols, group)[ci]) || 0), 0)
  );
  const levelCounts = Object.fromEntries(PERFORMANCE_LEVELS.map((L) => [L, 0]));
  const rowData = group.rows.map((a, i) => {
    const earned = earnedByQuestionForGroup(a, cols, group);
    const hasCells = earned.some((v) => v != null);
    const max = roundScoreValue(cols.reduce((s, c) => s + c.points, 0) || a.total || 0);
    const got = hasCells ? roundScoreValue(earned.reduce((s, v) => s + (Number(v) || 0), 0)) : a.score;
    const pct = max > 0 ? (got / max) * 100 : 0;
    const level = performanceLevel(pct);
    levelCounts[level] += 1;
    return { a, i, earned, hasCells, max, got, pct, level };
  });
  const totalPossibleAll = rowData.reduce((s, r) => s + r.max, 0);
  const totalEarnedAll = rowData.reduce((s, r) => s + r.got, 0);
  const overallPct = totalPossibleAll > 0 ? (totalEarnedAll / totalPossibleAll) * 100 : 0;
  const variantText = (group.variantLabels || []).filter(Boolean).join(", ");

  return (
    <div>
      <div className="cn-card rounded-xl p-4 mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="cn-tag mr-2">{group.subject}</span>
            {combined ? <span className="cn-tag mr-2">Нэгтгэсэн анализ</span> : null}
            {paper ? <span className="cn-tag mr-2">Цаасан шалгалт</span> : null}
            <span className="text-base font-semibold" style={{ color: "#0F172A" }}>{group.quizTitle}</span>
            <p className="text-xs mt-1.5" style={{ color: "#64748B" }}>
              {n} сурагч
              {combined && variantText ? ` · ${variantText} хувилбар` : ""}
              {cols.length ? ` · ${cols.length} даалгавар` : ""}
              {paper ? " · гараар оруулсан оноо" : " · мөр дээр дарж хариуг харна"}
            </p>
            {combined ? (
              <p className="text-xs mt-1" style={{ color: "#64748B" }}>
                Даалгавар бүрийн гүйцэтгэлийг блюпринтийн дугаар, оноогоор нэгтгэсэн.
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {paper && onEditPaper ? (
              <button
                type="button"
                onClick={onEditPaper}
                className="cn-btn-primary rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-1.5"
              >
                <PencilLine size={13} /> Оноо засах
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => exportQuizGradebook(group)}
              className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-1.5"
            >
              <Download size={13} /> Excel татах
            </button>
            {paper && onDeletePaper ? (
              <button
                type="button"
                onClick={onDeletePaper}
                className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium"
                style={{ color: "#9A3324" }}
              >
                Устгах
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {PERFORMANCE_LEVELS.map((L) => (
            <span key={L} className="cn-tag">
              {L} · {levelCounts[L]}
            </span>
          ))}
        </div>
      </div>
      {n === 0 ? (
        paper ? (
          <div>
            <EmptyState text="Энэ цаасан шалгалтын оноо хараахан оруулаагүй байна." />
            {onEditPaper ? (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onEditPaper}
                  className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium inline-flex items-center gap-1.5"
                >
                  <PencilLine size={14} /> Оноо оруулах
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState text="Энэ шалгалтыг одоогоор сурагч өгөөгүй байна." />
        )
      ) : (
        <div className="cn-card rounded-xl overflow-x-auto">
          <table className="cn-grade">
            <thead>
              <tr>
                <th className="text-center cn-sticky-num">№</th>
                <th className="text-left cn-sticky-name">Сурагчийн нэр</th>
                {combined ? <th className="text-center">Хувилбар</th> : null}
                <th className="text-center">Оролдлого</th>
                {cols.map((c) => (
                  <th key={c.index} className="text-center" title={combined ? `Даалгавар ${c.index + 1}` : (plainTextFromHtml(c.text) || `Даалгавар ${c.index + 1}`)}>
                    <span className="cn-qnum">{c.index + 1}</span>
                  </th>
                ))}
                <th className="text-center cn-sep">Авах</th>
                <th className="text-center">Авсан</th>
                <th className="text-center">Гүйцэтгэл</th>
                <th className="text-center">Түвшин</th>
                <th className="text-center">Дахин өгөх</th>
              </tr>
              <tr>
                <th className="cn-sticky-num" />
                <th className="text-left cn-sticky-name" style={{ fontWeight: 500 }}>Даалгаврын оноо</th>
                {combined ? <th /> : null}
                <th />
                {cols.map((c) => (
                  <th key={c.index} className="text-center">{c.points}</th>
                ))}
                <th className="cn-sep" />
                <th />
                <th />
                <th />
                <th />
              </tr>
            </thead>
            <tbody>
              {rowData.map(({ a, i, earned, max, got, pct, level }) => {
                const key = `${group.key}:${a.studentName}`;
                const open = openKey === key;
                const student = findStudentForAttempt(students, a);
                const tries = attemptCountForRow(group.attempts, a, student);
                const rowQuizId = a.quizId && !String(a.quizId).startsWith("title:") ? a.quizId : quizId;
                const pending = student?.id ? pendingRetakeGrant(retakeGrants, rowQuizId, student.id) : null;
                return (
                  <tr
                    key={a.id}
                    className={open ? "cn-grade-open" : ""}
                    onClick={() => {
                      if (paper) return;
                      setOpenKey(open ? null : key);
                    }}
                    style={{ cursor: paper ? "default" : "pointer" }}
                  >
                    <td className="text-center cn-sticky-num" style={{ color: "#64748B" }}>{i + 1}</td>
                    <td className="font-medium cn-sticky-name">{a.studentName}</td>
                    {combined ? (
                      <td className="text-center">
                        <span className="cn-tag">{a.variantLabel || "—"}</span>
                      </td>
                    ) : null}
                    <td className="text-center">
                      <span
                        className="cn-tag"
                        style={tries >= 2 ? { background: "#FBE7E4", color: "#9A3324" } : undefined}
                      >
                        {tries} удаа
                      </span>
                    </td>
                    {earned.map((v, ci) => {
                      const full = v != null && v === cols[ci].points && cols[ci].points > 0;
                      const zero = v === 0;
                      const cls = v == null ? "" : full ? "cn-score cn-score-ok" : zero ? "cn-score cn-score-bad" : "cn-score cn-score-mid";
                      return (
                        <td key={ci} className="text-center">
                          {v == null ? <span style={{ color: "#D5DCE8" }}>—</span> : <span className={cls}>{v}</span>}
                        </td>
                      );
                    })}
                    <td className="text-center cn-sep" style={{ color: "#64748B" }}>{max}</td>
                    <td className="text-center font-semibold">{got}</td>
                    <td className="text-center">
                      <span className={pct >= 60 ? "cn-score cn-score-ok" : "cn-score cn-score-bad"}>
                        {pct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="text-center">
                      <span className="cn-level">{level}</span>
                    </td>
                    <td className="text-center" onClick={(e) => e.stopPropagation()}>
                      {pending ? (
                        <span className="cn-tag" style={{ background: "#EAEFF8", color: "#24478F" }}>
                          Зөвшөөрсөн
                        </span>
                      ) : student?.id && rowQuizId && grantQuizRetake ? (
                        <button
                          type="button"
                          disabled={grantBusy === student.id}
                          onClick={async () => {
                            setGrantBusy(student.id);
                            await grantQuizRetake(rowQuizId, student.id);
                            setGrantBusy(null);
                          }}
                          className="cn-btn-secondary rounded-md px-2 py-1 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <RotateCcw size={12} />
                          {grantBusy === student.id ? "..." : "Дахин өгүүлэх"}
                        </button>
                      ) : (
                        <span style={{ color: "#D5DCE8" }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="cn-sticky-num" />
                <td className="cn-sticky-name">Авах оноо</td>
                {combined ? <td /> : null}
                <td />
                {colPossible.map((v, i) => (
                  <td key={i} className="text-center">{v}</td>
                ))}
                <td className="text-center cn-sep">{totalPossibleAll}</td>
                <td />
                <td />
                <td />
                <td />
              </tr>
              <tr>
                <td className="cn-sticky-num" />
                <td className="cn-sticky-name">Авсан оноо</td>
                {combined ? <td /> : null}
                <td />
                {colEarned.map((v, i) => (
                  <td key={i} className="text-center">{v}</td>
                ))}
                <td className="cn-sep" />
                <td className="text-center">{totalEarnedAll}</td>
                <td />
                <td />
                <td />
              </tr>
              <tr>
                <td className="cn-sticky-num" />
                <td className="cn-sticky-name">Гүйцэтгэл</td>
                {combined ? <td /> : null}
                <td />
                {colPossible.map((p, i) => {
                  const pct = p > 0 ? (colEarned[i] / p) * 100 : 0;
                  return (
                    <td key={i} className="text-center">
                      <span className={pct >= 60 ? "cn-score cn-score-ok" : "cn-score cn-score-bad"}>
                        {pct.toFixed(1)}%
                      </span>
                    </td>
                  );
                })}
                <td className="cn-sep" />
                <td />
                <td className="text-center">
                  <span className={overallPct >= 60 ? "cn-score cn-score-ok" : "cn-score cn-score-bad"}>
                    {overallPct.toFixed(1)}%
                  </span>
                </td>
                <td />
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {!paper && openKey && openKey.startsWith(`${group.key}:`) ? (
        <div className="mt-3 cn-card rounded-xl overflow-hidden">
          {(() => {
            const name = openKey.slice(group.key.length + 1);
            const row = group.rows.find((r) => r.studentName === name);
            if (!row) return null;
            const rowQuiz = row.sourceQuiz || group.quiz;
            return (
              <div>
                <div className="px-3 py-2 text-sm font-semibold" style={{ background: "#EAEFF8", color: "#24478F" }}>
                  {row.studentName}{row.variantLabel ? ` · ${row.variantLabel} хувилбар` : ""} — асуулт бүрийн хариу
                </div>
                <AttemptBreakdown details={orderDetailsForTeacher(row.details, rowQuiz)} />
              </div>
            );
          })()}
        </div>
      ) : null}
    </div>
  );
}

function emptyPaperScores(classStudents, taskCount) {
  const scores = {};
  (classStudents || []).forEach((student) => {
    scores[student.id] = Array.from({ length: taskCount }, () => "");
  });
  return scores;
}

function paperScoresFromAttempts(classStudents, quiz, attempts) {
  const taskCount = quiz?.questions?.length || 1;
  const scores = emptyPaperScores(classStudents, taskCount);
  (classStudents || []).forEach((student) => {
    const related = (attempts || [])
      .filter((a) => a.quizId === quiz?.id && attemptMatchesStudent(a, student))
      .sort((a, b) => b.date - a.date);
    const latest = related[0];
    if (!latest) return;
    const columns = quizQuestionColumns(quiz, [latest]);
    const earned = earnedByQuestion(latest, columns, quiz);
    scores[student.id] = columns.map((_, i) => (earned[i] == null ? "" : String(earned[i])));
  });
  return scores;
}

function PaperExamEditor({
  selectedClass,
  students = [],
  subjects = [],
  teacherHeaderTitle = "",
  quiz = null,
  attempts = [],
  savePaperExam,
  onCancel,
  onSaved,
}) {
  const classStudents = sortStudents((students || []).filter((s) => s.classId === selectedClass?.id));
  const subjectOptions = quizSubjectNames(teacherHeaderTitle, subjects);
  const [title, setTitle] = useState(quiz?.title || "");
  const [subject, setSubject] = useState(quiz?.subject || subjectOptions[0] || "");
  const [taskPoints, setTaskPoints] = useState(() =>
    quiz?.questions?.length ? quiz.questions.map((q) => questionPoints(q)) : Array.from({ length: 10 }, () => 1)
  );
  const [scores, setScores] = useState(() =>
    quiz ? paperScoresFromAttempts(classStudents, quiz, attempts) : emptyPaperScores(classStudents, 10)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const totalPoints = taskPoints.reduce((sum, p) => sum + (Number(p) || 0), 0);

  function resizeTasks(nextCount) {
    const count = Math.max(1, Math.min(40, Math.round(Number(nextCount) || 1)));
    setTaskPoints((prev) => {
      const next = prev.slice(0, count);
      while (next.length < count) next.push(1);
      return next;
    });
    setScores((prev) => {
      const next = {};
      classStudents.forEach((student) => {
        const row = [...(prev[student.id] || [])];
        while (row.length < count) row.push("");
        next[student.id] = row.slice(0, count);
      });
      return next;
    });
  }

  function updateTaskPoints(index, value) {
    setTaskPoints((prev) => prev.map((p, i) => (i === index ? value : p)));
  }

  function updateScore(studentId, taskIndex, value) {
    setScores((prev) => {
      const row = [...(prev[studentId] || Array.from({ length: taskPoints.length }, () => ""))];
      row[taskIndex] = value;
      return { ...prev, [studentId]: row };
    });
  }

  function focusScoreCell(studentIndex, taskIndex) {
    const el = document.querySelector(`[data-paper-score="${studentIndex}-${taskIndex}"]`);
    if (el) el.focus();
  }

  async function handleSave() {
    setError("");
    const points = taskPoints.map((p) => paperPoints(p));
    if (taskPoints.some((p) => {
      const n = parseScoreNumber(p);
      return String(p).trim() === "" || !Number.isFinite(n) || n <= 0;
    })) {
      setError("Даалгавар бүрийн авах оноог 0-ээс их тоогоор оруулна уу. Бутархай оноо оруулж болно.");
      return;
    }
    for (const student of classStudents) {
      const row = scores[student.id] || [];
      for (let i = 0; i < points.length; i++) {
        if (row[i] === "" || row[i] == null) continue;
        const n = parseScoreNumber(row[i]);
        if (!Number.isFinite(n) || n < 0 || n > points[i]) {
          setError(`${studentDisplayName(student)}: ${i + 1}-р даалгаврын оноо 0–${points[i]} хооронд байна.`);
          return;
        }
      }
    }
    setSaving(true);
    const result = await savePaperExam?.({
      quizId: quiz?.id || null,
      classId: selectedClass.id,
      title,
      subject,
      taskPoints: points,
      studentScores: scores,
    });
    setSaving(false);
    if (!result?.ok) {
      setError(result?.error || "Оноо хадгалахад алдаа гарлаа.");
      return;
    }
    onSaved?.(result.quizId);
  }

  return (
    <div>
      <BackRow
        onBack={onCancel}
        title={quiz ? `${selectedClass.name} анги — оноо засах` : `${selectedClass.name} анги — цаасан шалгалт`}
      />
      <div className="cn-card rounded-xl p-5 mb-4">
        <p className="text-xs mb-3" style={{ color: "#64748B" }}>
          Цаасаар авсан шалгалтын даалгавар бүрийн оноог оруулаад хадгална. Дараа нь үр дүнгийн анализ, Excel татах боломжтой.
        </p>
        <input
          className="cn-input w-full px-3 py-2 text-sm mb-3"
          placeholder="Шалгалтын нэр"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <SubjectSelect options={subjectOptions} value={subject} onChange={setSubject} />
        {subjectOptions.length === 0 ? (
          <p className="text-xs mb-3" style={{ color: "#9A3324" }}>
            Судлагдахуун сонгохын тулд эхлээд багшийн мэдээлэл хэсэгт судлагдахуун нэмнэ үү.
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <label className="text-sm">
            <span className="block text-xs mb-1" style={{ color: "#64748B" }}>Даалгаврын тоо</span>
            <input
              type="number"
              min={1}
              max={40}
              className="cn-input w-24 px-3 py-2 text-sm"
              value={taskPoints.length}
              onChange={(e) => resizeTasks(e.target.value)}
            />
          </label>
          <div className="text-xs pb-2" style={{ color: "#64748B" }}>
            Нийт оноо: <span className="font-semibold" style={{ color: "#24478F" }}>{totalPoints}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {taskPoints.map((points, i) => (
            <label key={i} className="text-xs" style={{ color: "#64748B" }}>
              <span className="block mb-1">{i + 1}-р даалгавар</span>
              <input
                type="text"
                inputMode="decimal"
                className="cn-input w-16 px-2 py-1.5 text-sm text-center"
                value={points}
                onChange={(e) => updateTaskPoints(i, e.target.value)}
              />
            </label>
          ))}
        </div>
      </div>

      {classStudents.length === 0 ? (
        <EmptyState text="Энэ ангид сурагч бүртгээгүй байна. Эхлээд Анги хэсэгт сурагч нэмнэ үү." />
      ) : (
        <div className="cn-card rounded-xl overflow-x-auto mb-4">
          <table className="cn-grade">
            <thead>
              <tr>
                <th className="text-center cn-sticky-num">№</th>
                <th className="text-left cn-sticky-name">Сурагчийн нэр</th>
                {taskPoints.map((_, i) => (
                  <th key={i} className="text-center">
                    <span className="cn-qnum">{i + 1}</span>
                  </th>
                ))}
                <th className="text-center cn-sep">Авсан</th>
              </tr>
              <tr>
                <th className="cn-sticky-num" />
                <th className="text-left cn-sticky-name" style={{ fontWeight: 500 }}>Даалгаврын оноо</th>
                {taskPoints.map((points, i) => (
                  <th key={i} className="text-center">{points}</th>
                ))}
                <th className="cn-sep" />
              </tr>
            </thead>
            <tbody>
              {classStudents.map((student, studentIndex) => {
                const row = scores[student.id] || [];
                const got = roundScoreValue(row.reduce((sum, value, i) => {
                  const n = clampPaperScore(value, parseScoreNumber(taskPoints[i]) || 0);
                  return sum + (n || 0);
                }, 0));
                const anyFilled = row.some((value) => value !== "" && value != null);
                return (
                  <tr key={student.id}>
                    <td className="text-center cn-sticky-num" style={{ color: "#64748B" }}>
                      {student.studentNo || studentIndex + 1}
                    </td>
                    <td className="font-medium cn-sticky-name">{studentDisplayName(student)}</td>
                    {taskPoints.map((max, taskIndex) => (
                      <td key={taskIndex} className="text-center">
                        <input
                          data-paper-score={`${studentIndex}-${taskIndex}`}
                          type="text"
                          inputMode="decimal"
                          className="cn-input cn-score-input"
                          value={row[taskIndex] ?? ""}
                          onChange={(e) => updateScore(student.id, taskIndex, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const nextStudent = studentIndex + 1;
                              if (nextStudent < classStudents.length) focusScoreCell(nextStudent, taskIndex);
                            }
                          }}
                        />
                      </td>
                    ))}
                    <td className="text-center cn-sep font-semibold">
                      {anyFilled ? got : <span style={{ color: "#D5DCE8" }}>—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {error ? (
        <div className="mb-3 text-sm px-3 py-2 rounded" style={{ background: "#FBE7E4", color: "#9A3324" }}>
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || classStudents.length === 0}
          className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40 inline-flex items-center gap-1.5"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : null}
          Оноо хадгалах
        </button>
        <button type="button" onClick={onCancel} className="text-xs underline" style={{ color: "#64748B" }}>
          Болих
        </button>
      </div>
    </div>
  );
}

function ResultsTable({
  setTab,
  attempts,
  quizzes = [],
  students = [],
  classes = [],
  subjects = [],
  teacherHeaderTitle = "",
  retakeGrants = [],
  grantQuizRetake,
  savePaperExam,
  deletePaperExam,
}) {
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [selectedQuizId, setSelectedQuizId] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  const [combineMode, setCombineMode] = useState(false);
  const [combineIds, setCombineIds] = useState([]);
  const [paperEdit, setPaperEdit] = useState(null);

  const selectedClass = (classes || []).find((c) => c.id === selectedClassId) || null;
  const classAttempts = selectedClass ? attemptsForClass(attempts, students, selectedClass.id) : [];
  const classStudents = selectedClass ? students.filter((s) => s.classId === selectedClass.id) : students;

  const classQuizzes = (() => {
    if (!selectedClass) return [];
    const takenIds = new Set(classAttempts.map((a) => a.quizId).filter(Boolean));
    const takenTitles = new Set(classAttempts.filter((a) => !a.quizId).map((a) => a.quizTitle));
    const list = (quizzes || []).filter(
      (q) => quizBelongsToClass(q, selectedClass) || takenIds.has(q.id)
    );
    classAttempts.forEach((a) => {
      if (a.quizId && !list.some((q) => q.id === a.quizId) && !quizzes.some((q) => q.id === a.quizId)) {
        list.push({
          id: a.quizId,
          title: a.quizTitle,
          subject: a.subject,
          questions: [],
          durationMinutes: 30,
        });
      }
    });
    const orphanTitles = [...takenTitles].filter((t) => !list.some((q) => q.title === t));
    orphanTitles.forEach((title) => {
      const sample = classAttempts.find((a) => a.quizTitle === title);
      list.push({
        id: `title:${title}`,
        title,
        subject: sample?.subject || "",
        questions: [],
        durationMinutes: 30,
      });
    });
    return list
      .map((q) => {
        const related = classAttempts.filter(
          (a) => (q.id && a.quizId === q.id) || a.quizTitle === q.title
        );
        const latest = related.reduce((m, a) => (a.date > (m || 0) ? a.date : m), 0);
        const studentNames = [...new Set(related.map((a) => a.studentName))];
        return { quiz: q, attemptCount: related.length, uniqueStudents: studentNames.length, studentNames, latest };
      })
      .sort((a, b) => (b.latest || 0) - (a.latest || 0) || String(a.quiz.title).localeCompare(String(b.quiz.title), "mn"));
  })();

  const variantGroups = groupClassQuizzesForResults(classQuizzes);
  const selectedQuizItem = classQuizzes.find((x) => x.quiz.id === selectedQuizId) || null;
  const selectedVariantGroup = variantGroups.find((g) => g.key === selectedQuizId) || null;
  const selectedManualQuizzes = String(selectedQuizId || "").startsWith("combined:manual:")
    ? classQuizzes.filter((item) => combineIds.includes(item.quiz.id)).map((item) => item.quiz)
    : [];

  function resetCombine() {
    setCombineMode(false);
    setCombineIds([]);
  }

  function toggleCombineId(id) {
    setCombineIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function openCombined(key) {
    setSelectedQuizId(key);
    setOpenKey(null);
    setCombineMode(false);
  }

  if (classes.length === 0) {
    const groups = groupAttemptsByQuiz(attempts, quizzes, students);
    const looseItems = groups.map((g) => ({
      quiz: g.quiz || { id: g.quizId || g.key, title: g.quizTitle, subject: g.subject, questions: [] },
      uniqueStudents: g.rows.length,
      studentNames: g.rows.map((r) => r.studentName),
      attemptCount: g.attempts.length,
      latest: g.attempts.reduce((m, a) => (a.date > (m || 0) ? a.date : m), 0),
    }));
    const looseVariantGroups = groupClassQuizzesForResults(looseItems);
    const selectedLooseCombined = looseVariantGroups.find((g) => g.key === selectedQuizId) || null;
    const selectedLooseManual = String(selectedQuizId || "").startsWith("combined:manual:")
      ? looseItems.filter((item) => combineIds.includes(item.quiz.id)).map((item) => item.quiz)
      : [];

    if (!selectedQuizId) {
      return (
        <div>
          <BackRow onBack={() => setTab("home")} title="Сурагчдын үр дүн" />
          {groups.length === 0 ? (
            <EmptyState text="Одоогоор шалгалт өгсөн сурагч алга." />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-xs" style={{ color: "#64748B" }}>
                  А, Б хувилбартай шалгалтын анализыг нэгтгэж харна.
                </p>
                {groups.length >= 2 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCombineMode((v) => !v);
                      setCombineIds([]);
                    }}
                    className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Layers size={13} />
                    {combineMode ? "Болих" : "Хувилбар нэгтгэх"}
                  </button>
                ) : null}
              </div>
              {looseVariantGroups.length ? (
                <div className="grid sm:grid-cols-2 gap-3 mb-3">
                  {looseVariantGroups.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => openCombined(g.key)}
                      className="cn-card rounded-lg p-4 text-left transition-transform hover:-translate-y-0.5"
                    >
                      <span className="cn-tag mr-2">{g.subject}</span>
                      <span className="cn-tag">Нэгтгэсэн анализ</span>
                      <div className="font-semibold mt-2">{g.baseTitle}</div>
                      <div className="text-xs mt-1" style={{ color: "#64748B" }}>
                        {g.variantLabels.join(", ")} хувилбар · {g.uniqueStudents} сурагч өгсөн
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="grid sm:grid-cols-2 gap-3">
                {groups.map((g) => {
                  const id = g.quizId || g.key;
                  const checked = combineIds.includes(id);
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => {
                        if (combineMode) toggleCombineId(id);
                        else setSelectedQuizId(id);
                      }}
                      className="cn-card rounded-lg p-4 text-left transition-transform hover:-translate-y-0.5"
                      style={checked ? { borderColor: "#24478F" } : undefined}
                    >
                      <span className="cn-tag">{g.subject}</span>
                      {combineMode ? (
                        <span className="cn-tag ml-2">{checked ? "Сонгосон" : "Сонгох"}</span>
                      ) : null}
                      <div className="font-semibold mt-2">{g.quizTitle}</div>
                      <div className="text-xs mt-1" style={{ color: "#64748B" }}>{g.rows.length} сурагч өгсөн</div>
                    </button>
                  );
                })}
              </div>
              {combineMode ? (
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={combineIds.length < 2}
                    onClick={() => openCombined(`combined:manual:${[...combineIds].sort().join(",")}`)}
                    className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40"
                  >
                    Сонгосон {combineIds.length} шалгалтыг нэгтгэж харах
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      );
    }
    const group = selectedLooseCombined
      ? makeCombinedQuizAnalysisGroup(selectedLooseCombined.quizzes, attempts, students)
      : selectedLooseManual.length >= 2
        ? makeCombinedQuizAnalysisGroup(selectedLooseManual, attempts, students)
        : groups.find((g) => g.quizId === selectedQuizId || g.key === selectedQuizId);
    return (
      <div>
        <BackRow
          onBack={() => {
            setSelectedQuizId(null);
            setOpenKey(null);
          }}
          title={group?.quizTitle || "Шалгалтын анализ"}
        />
        {group ? (
          <QuizAnalysisView
            group={group}
            openKey={openKey}
            setOpenKey={setOpenKey}
            students={students}
            retakeGrants={retakeGrants}
            grantQuizRetake={grantQuizRetake}
          />
        ) : (
          <EmptyState text="Шалгалт олдсонгүй." />
        )}
      </div>
    );
  }

  if (!selectedClass) {
    return (
      <div>
        <BackRow onBack={() => setTab("home")} title="Сурагчдын үр дүн" />
        <p className="text-xs mb-4" style={{ color: "#64748B" }}>
          Ангиа сонгоод тухайн ангийн авсан шалгалтуудыг харна. Цаасаар авсан шалгалтын оноог анги дотроос гараар оруулна.
        </p>
        {classes.length === 0 ? (
          <EmptyState text="Одоогоор анги үүсгээгүй байна." />
        ) : (
          <div className="space-y-2">
            {sortClasses(classes).map((c) => {
              const classAtt = attemptsForClass(attempts, students, c.id);
              const quizCount = new Set(
                classAtt.map((a) => a.quizId || a.quizTitle).filter(Boolean)
              ).size;
              const assigned = (quizzes || []).filter((q) => quizBelongsToClass(q, c)).length;
              const shown = Math.max(quizCount, assigned);
              const studentCount = students.filter((s) => s.classId === c.id).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedClassId(c.id);
                    setSelectedQuizId(null);
                    setOpenKey(null);
                    resetCombine();
                  }}
                  className="cn-card rounded-lg p-4 w-full text-left transition-transform hover:-translate-y-0.5"
                >
                  <div className="text-sm font-medium" style={{ color: "#24478F" }}>{c.name} анги</div>
                  <div className="text-xs mt-1.5 flex flex-wrap gap-x-3" style={{ color: "#64748B" }}>
                    <span>{studentCount} сурагч</span>
                    <span>{shown} шалгалт</span>
                    <span>{classAtt.length} оролдлого</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (paperEdit && selectedClass) {
    const editingQuiz = paperEdit.quizId ? (quizzes || []).find((q) => q.id === paperEdit.quizId) || null : null;
    return (
      <PaperExamEditor
        selectedClass={selectedClass}
        students={students}
        subjects={subjects}
        teacherHeaderTitle={teacherHeaderTitle}
        quiz={editingQuiz}
        attempts={attempts}
        savePaperExam={savePaperExam}
        onCancel={() => setPaperEdit(null)}
        onSaved={(quizId) => {
          setPaperEdit(null);
          setSelectedQuizId(quizId);
          setOpenKey(null);
        }}
      />
    );
  }

  if (!selectedQuizItem && !selectedVariantGroup && selectedManualQuizzes.length < 2) {
    return (
      <div>
        <BackRow
          onBack={() => {
            setSelectedClassId(null);
            setSelectedQuizId(null);
            setOpenKey(null);
            setPaperEdit(null);
            resetCombine();
          }}
          title={`${selectedClass.name} анги — шалгалтууд`}
        />
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setPaperEdit({ quizId: null })}
            className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium inline-flex items-center gap-1.5"
          >
            <PencilLine size={14} /> Цаасан шалгалтын оноо оруулах
          </button>
        </div>
        {classQuizzes.length === 0 ? (
          <EmptyState text="Энэ ангид одоогоор шалгалт алга. Цаасаар авсан шалгалтын оноог дээрх товчоор оруулна уу." />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs" style={{ color: "#64748B" }}>
                А, Б хувилбартай шалгалтын анализыг нэгтгэж харна.
              </p>
              {classQuizzes.length >= 2 ? (
                <button
                  type="button"
                  onClick={() => {
                    setCombineMode((v) => !v);
                    setCombineIds([]);
                  }}
                  className="cn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Layers size={13} />
                  {combineMode ? "Болих" : "Хувилбар нэгтгэх"}
                </button>
              ) : null}
            </div>
            {variantGroups.length ? (
              <div className="grid sm:grid-cols-2 gap-3 mb-3">
                {variantGroups.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => openCombined(g.key)}
                    className="cn-card rounded-lg p-4 text-left transition-transform hover:-translate-y-0.5"
                  >
                    <span className="cn-tag mr-2">{g.subject}</span>
                    <span className="cn-tag">Нэгтгэсэн анализ</span>
                    <div className="font-semibold mt-2">{g.baseTitle}</div>
                    <div className="text-xs mt-1.5 flex flex-wrap gap-x-3" style={{ color: "#64748B" }}>
                      <span>{g.variantLabels.join(", ")} хувилбар</span>
                      <span>{g.uniqueStudents} сурагч өгсөн</span>
                      {g.attemptCount > g.uniqueStudents ? <span>{g.attemptCount} оролдлого</span> : null}
                    </div>
                    {g.latest ? (
                      <div className="text-xs mt-1" style={{ color: "#64748B" }}>{fmtDate(g.latest)}</div>
                    ) : (
                      <div className="text-xs mt-1" style={{ color: "#8A5A00" }}>Одоогоор өгөөгүй</div>
                    )}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="grid sm:grid-cols-2 gap-3">
              {classQuizzes.map(({ quiz, uniqueStudents, attemptCount, latest }) => {
                const checked = combineIds.includes(quiz.id);
                return (
                  <button
                    key={quiz.id}
                    type="button"
                    onClick={() => {
                      if (combineMode) toggleCombineId(quiz.id);
                      else if (quiz.isPaper && uniqueStudents === 0) {
                        setPaperEdit({ quizId: quiz.id });
                      } else {
                        setSelectedQuizId(quiz.id);
                        setOpenKey(null);
                      }
                    }}
                    className="cn-card rounded-lg p-4 text-left transition-transform hover:-translate-y-0.5"
                    style={checked ? { borderColor: "#24478F" } : undefined}
                  >
                    <span className="cn-tag">{quiz.subject}</span>
                    {quiz.isPaper ? <span className="cn-tag ml-2">Цаасан шалгалт</span> : null}
                    {combineMode ? (
                      <span className="cn-tag ml-2">{checked ? "Сонгосон" : "Сонгох"}</span>
                    ) : null}
                    <div className="font-semibold mt-2">{quiz.title}</div>
                    <div className="text-xs mt-1.5 flex flex-wrap gap-x-3" style={{ color: "#64748B" }}>
                      <span>{quiz.questions?.length ? `${quiz.questions.length} асуулт` : null}</span>
                      <span>{uniqueStudents} сурагч өгсөн</span>
                      {attemptCount > uniqueStudents ? <span>{attemptCount} оролдлого</span> : null}
                    </div>
                    {latest ? (
                      <div className="text-xs mt-1" style={{ color: "#64748B" }}>{fmtDate(latest)}</div>
                    ) : (
                      <div className="text-xs mt-1" style={{ color: "#8A5A00" }}>
                        {quiz.isPaper ? "Оноо оруулаагүй" : "Одоогоор өгөөгүй"}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            {combineMode ? (
              <div className="mt-4">
                <button
                  type="button"
                  disabled={combineIds.length < 2}
                  onClick={() => openCombined(`combined:manual:${[...combineIds].sort().join(",")}`)}
                  className="cn-btn-primary rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40"
                >
                  Сонгосон {combineIds.length} шалгалтыг нэгтгэж харах
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    );
  }

  const group = selectedVariantGroup
    ? makeCombinedQuizAnalysisGroup(selectedVariantGroup.quizzes, classAttempts, classStudents)
    : selectedManualQuizzes.length >= 2
      ? makeCombinedQuizAnalysisGroup(selectedManualQuizzes, classAttempts, classStudents)
      : makeQuizAnalysisGroup(selectedQuizItem.quiz, classAttempts, classStudents);
  return (
    <div>
      <BackRow
        onBack={() => {
          setSelectedQuizId(null);
          setOpenKey(null);
        }}
        title={group.quizTitle}
      />
      <QuizAnalysisView
        group={group}
        openKey={openKey}
        setOpenKey={setOpenKey}
        students={classStudents}
        retakeGrants={retakeGrants}
        grantQuizRetake={grantQuizRetake}
        onEditPaper={
          isPaperQuiz(group.quiz)
            ? () => setPaperEdit({ quizId: group.quiz.id })
            : undefined
        }
        onDeletePaper={
          isPaperQuiz(group.quiz) && deletePaperExam
            ? async () => {
                const ok = await deletePaperExam(group.quiz.id);
                if (ok) {
                  setSelectedQuizId(null);
                  setOpenKey(null);
                }
              }
            : undefined
        }
      />
    </div>
  );
}

/* ---------------- STUDENT ---------------- */

function studentGradeGroups(groups, grade) {
  const hasGrade = Number.isFinite(grade) && grade > 0;
  return (groups || []).filter((item) => !item.subjectId && (!hasGrade || item.grade === grade));
}

function StudentLessonTree({ groups, grade, selectedId, onOpen }) {
  const gradeGroups = studentGradeGroups(groups, grade);
  function renderBranch(parentId, depth) {
    const items = gradeGroups
      .filter((item) => (parentId ? item.parentId === parentId : !item.parentId))
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "mn"));
    if (!items.length) return null;
    return items.map((folder) => {
      const active = folder.id === selectedId;
      return (
        <div key={folder.id} style={{ marginLeft: depth ? 14 : 0 }}>
          <button
            type="button"
            onClick={() => onOpen(folder.id)}
            className="w-full flex items-center gap-2 text-left rounded-lg px-2 py-1.5"
            style={{ background: active ? "#EAEFF8" : "transparent" }}
          >
            {isTypingFolderName(folder.name) ? <Keyboard size={14} color="#1F6B4A" /> : <Folder size={14} color="#24478F" />}
            <span className="text-sm truncate" style={{ color: "#0F172A" }}>{folder.name}</span>
          </button>
          {renderBranch(folder.id, depth + 1)}
        </div>
      );
    });
  }
  const tree = renderBranch(null, 0);
  if (!tree) {
    return <p className="text-sm" style={{ color: "#64748B" }}>Жагсаалт алга. Багш анги дээрээ хичээл нэмсний дараа энд гарна.</p>;
  }
  return <div className="space-y-0.5">{tree}</div>;
}

function StudentFolderLessons({ studentId, grade, groups = [], materials = [], course, onOpenMaterial, folderId, setFolderId, showKeyboard = true }) {
  const hasGrade = Number.isFinite(grade) && grade > 0;
  const gradeGroups = groups.filter((item) => !item.subjectId && (!hasGrade || item.grade === grade));
  const selected = gradeGroups.find((item) => item.id === folderId) || null;
  const branchIds = selected ? new Set([selected.id, ...descendantGroupIds(gradeGroups, selected.id)]) : null;
  const folderMaterials = selected ? materials.filter((item) => branchIds.has(item.groupId)) : materials.filter((item) => !item.groupId);

  const typingOpen = selected && folderOpensTyping(gradeGroups, selected);

  return (
    <div>
      <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-3 items-start">
        <aside className="cn-card rounded-2xl p-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] overflow-y-auto">
          <h3 className="font-semibold mb-3" style={{ color: "#0F172A" }}>
            Хичээлийн жагсаалт{hasGrade ? ` · ${grade}-р анги` : ""}
          </h3>
          <StudentLessonTree groups={groups} grade={grade} selectedId={folderId} onOpen={setFolderId} />
        </aside>
        <div className="min-w-0">
          {typingOpen ? (
            <TypingCourse
              studentId={studentId}
              materials={folderMaterials}
              materialGroups={gradeGroups}
              course={course}
              onOpenMaterial={onOpenMaterial}
              showKeyboard={showKeyboard}
            />
          ) : selected ? (
            folderMaterials.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {folderMaterials.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenMaterial?.(item)}
                    className="cn-card rounded-lg p-4 text-left"
                  >
                    <span className="cn-tag">{item.grade ? `${item.grade}-р · ${item.subject}` : item.subject}</span>
                    <div className="font-semibold mt-2">{item.title}</div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm" style={{ color: "#64748B" }}>Энэ хавтаст материал алга.</p>
            )
          ) : (
            <p className="text-sm" style={{ color: "#64748B" }}>Зүүн жагсаалтаас хичээл сонгоно.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function StudentHome({ materialCount, quizzes, attempts, onOpenLessons, onOpenQuizzes, onOpenScores }) {
  const openQuizzes = (quizzes || []).filter((quiz) => quiz.isOpen).length;
  const recent = (attempts || []).slice(0, 5);
  const stats = [
    { label: "Материал", value: materialCount },
    { label: "Шалгалт", value: (quizzes || []).length },
    { label: "Нээлттэй шалгалт", value: openQuizzes },
    { label: "Оролдлого", value: (attempts || []).length },
  ];
  const actions = [
    {
      key: "lessons",
      icon: PencilLine,
      label: "Хичээл",
      hint: "Хичээл, материалаа нээнэ",
      stat: `${materialCount} материал`,
      tone: "#1F6B4A",
      wash: "#E4F0E9",
      onClick: onOpenLessons,
    },
    {
      key: "quizzes",
      icon: ClipboardList,
      label: "Шалгалт",
      hint: "Нээлттэй шалгалтаа өгнө",
      stat: `${(quizzes || []).length} шалгалт · ${openQuizzes} нээлттэй`,
      tone: "#8A5A00",
      wash: "#F8F0DC",
      onClick: onOpenQuizzes,
    },
    {
      key: "scores",
      icon: Trophy,
      label: "Үр дүн",
      hint: "Өөрийн оноогоо харна",
      stat: `${(attempts || []).length} оролдлого`,
      tone: "#7A3E6D",
      wash: "#F4E8F1",
      onClick: onOpenScores,
    },
  ];
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map((item) => (
            <div key={item.label} className="cn-card rounded-2xl px-4 py-4">
              <div className="text-2xl font-semibold tabular-nums leading-none" style={{ color: "#0F172A" }}>{item.value}</div>
              <div className="text-xs mt-2" style={{ color: "#64748B" }}>{item.label}</div>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.key}
                type="button"
                onClick={action.onClick}
                className="cn-card group rounded-2xl p-5 text-left flex flex-col min-h-[148px] transition-transform hover:-translate-y-0.5"
              >
                <span className="flex items-center justify-between">
                  <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: action.wash, color: action.tone }}>
                    <Icon size={20} />
                  </span>
                  <ChevronRight size={18} className="transition-transform group-hover:translate-x-0.5" color="#94A3B8" />
                </span>
                <span className="font-semibold text-lg mt-4 block" style={{ color: "#0F172A" }}>{action.label}</span>
                <span className="text-sm block mt-1" style={{ color: "#64748B" }}>{action.hint}</span>
                <span className="text-xs font-medium block mt-auto pt-4" style={{ color: action.tone }}>{action.stat}</span>
              </button>
            );
          })}
        </div>
      </div>
      <aside className="cn-card rounded-2xl p-5 xl:sticky xl:top-24">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="font-semibold text-sm" style={{ color: "#0F172A" }}>Сүүлийн оролдлогууд</h3>
          {attempts.length > 0 ? (
            <button type="button" onClick={onOpenScores} className="text-xs font-medium" style={{ color: "#24478F" }}>
              Бүгдийг харах
            </button>
          ) : null}
        </div>
        {recent.length === 0 ? (
          <p className="text-sm py-6 leading-relaxed" style={{ color: "#64748B" }}>
            Одоогоор шалгалтын оролдлого алга. Багш шалгалт нээсний дараа энд гарна.
          </p>
        ) : (
          <ul>
            {recent.map((attempt) => {
              const pct = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;
              const tone = pct >= 80 ? "#2F6F4E" : pct >= 50 ? "#24478F" : "#9A3324";
              const wash = pct >= 80 ? "#E4F0E9" : pct >= 50 ? "#EAEFF8" : "#FBE7E4";
              return (
                <li key={attempt.id} className="flex items-center justify-between gap-3 py-2.5 border-b last:border-b-0" style={{ borderColor: "#E6EAF2" }}>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{attempt.quizTitle}</div>
                    <div className="text-xs truncate" style={{ color: "#64748B" }}>
                      {attempt.subject || "Шалгалт"}
                      {attempt.date ? ` · ${fmtDate(attempt.date)}` : ""}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums" style={{ background: wash, color: tone }}>
                    {attempt.score}/{attempt.total}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}

function StudentView(props) {
  const { tab, setTab, lessons, lessonGroups = [], quizzes, myAttempts, studentSession, setActiveLesson, typingCourse = TYPING_LESSONS, showTypingKeyboard = true } = props;
  const [folderId, setFolderId] = useState(null);
  const studentGrade = Number(studentSession?.grade);
  const studentMaterials = (lessons || []).filter((material) => {
    if (!Number.isFinite(studentGrade) || studentGrade <= 0) return true;
    if (material.grade == null) return true;
    return material.grade === studentGrade;
  });
  const visibleQuizzes = (quizzes || []).filter((q) => quizVisibleToStudent(q, studentSession));
  const studentProps = { ...props, quizzes: visibleQuizzes };

  if (tab === "home") {
    return (
      <StudentHome
        materialCount={studentMaterials.length}
        quizzes={visibleQuizzes}
        attempts={myAttempts}
        onOpenLessons={() => { setFolderId(null); setTab("lessons"); }}
        onOpenQuizzes={() => setTab("quizzes")}
        onOpenScores={() => setTab("scores")}
      />
    );
  }

  if (tab === "lessons") {
    return (
      <StudentFolderLessons
        studentId={studentSession?.username || studentSession?.id || "guest"}
        grade={studentGrade}
        groups={lessonGroups}
        materials={studentMaterials}
        course={typingCourse}
        showKeyboard={showTypingKeyboard}
        onOpenMaterial={(item) => { setActiveLesson(item); setTab("lesson"); }}
        folderId={folderId}
        setFolderId={setFolderId}
      />
    );
  }
  if (tab === "lesson") return <LessonDetail {...studentProps} />;
  if (tab === "quizzes") return <QuizList {...studentProps} />;
  if (tab === "quiz") return <QuizTake {...studentProps} />;
  if (tab === "quiz-result") return <QuizResultView {...studentProps} />;
  if (tab === "scores") return <MyScores {...studentProps} />;
  return null;
}

function LessonDetail({ setTab, activeLesson }) {
  if (!activeLesson) return null;
  return (
    <div>
      <BackRow onBack={() => setTab("lessons")} title={activeLesson.title} />
      <div className="cn-card rounded-xl p-6">
        <span className="cn-tag">{activeLesson.grade ? `${activeLesson.grade}-р · ${activeLesson.subject}` : activeLesson.subject}</span>
        {activeLesson.fileUrl ? <PptViewer url={activeLesson.fileUrl} name={activeLesson.fileName} /> : null}
        {activeLesson.content ? (
          <p className="text-sm mt-4 whitespace-pre-wrap leading-relaxed">{activeLesson.content}</p>
        ) : null}
      </div>
    </div>
  );
}

function QuizList({ quizzes, startStudentQuiz, studentSession, myAttempts = [], retakeGrants = [] }) {
  return (
    <div>
      {quizzes.length === 0 ? (
        <EmptyState text={studentSession?.className ? `${studentSession.className} ангид одоогоор шалгалт алга.` : "Одоогоор шалгалт нэмэгдээгүй байна."} />
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {quizzes.map((q) => {
            const open = Boolean(q.isOpen);
            const inProgress = hasInProgressQuiz(q.id, studentSession?.username);
            const takenCount = studentAttemptsForQuiz(myAttempts, q, studentSession, studentSession?.name).length;
            const grant = pendingRetakeGrant(retakeGrants, q.id, studentSession?.id);
            const canStart = open && (inProgress || takenCount === 0 || Boolean(grant));
            const takenLocked = takenCount > 0 && !inProgress && !grant;
            return (
              <button
                key={q.id}
                type="button"
                disabled={!canStart}
                onClick={() => {
                  if (!canStart) return;
                  startStudentQuiz?.(q);
                }}
                className={"cn-card rounded-lg p-4 text-left transition-transform " + (canStart ? "hover:-translate-y-0.5" : "opacity-70 cursor-not-allowed")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="cn-tag">{q.subject}</span>
                  <span
                    className="text-xs font-semibold px-2 py-0.5 rounded"
                    style={{
                      background: grant && open ? "#EAEFF8" : open && !takenLocked ? "#E4F0E9" : "#FBE7E4",
                      color: grant && open ? "#24478F" : open && !takenLocked ? "#2F6F4E" : "#9A3324",
                    }}
                  >
                    {grant && open ? "Дахин өгөх" : takenLocked ? "Өгсөн" : open ? "Нээлттэй" : "Хаалттай"}
                  </span>
                </div>
                <div className="font-semibold mt-2">{q.title}</div>
                <div className="text-xs mt-1 flex flex-wrap gap-x-3" style={{ color: "#64748B" }}>
                  <span>{q.questions.length} асуулт</span>
                  <span>{quizTotalPoints(q.questions)} оноо</span>
                  <span className="inline-flex items-center gap-1"><Clock size={12} /> {q.durationMinutes || 30} мин</span>
                </div>
                {!open && (
                  <div className="text-xs mt-2 flex items-center gap-1" style={{ color: "#9A3324" }}>
                    <Lock size={12} /> Багш шалгалтыг эхлүүлээгүй байна
                  </div>
                )}
                {open && takenLocked && (
                  <div className="text-xs mt-2 flex items-center gap-1" style={{ color: "#9A3324" }}>
                    <Lock size={12} /> Өгсөн. Дахин өгөхийн тулд багш зөвшөөрнө
                  </div>
                )}
                {open && grant && !inProgress && (
                  <div className="text-xs mt-2" style={{ color: "#24478F" }}>
                    Багш дахин өгөхийг зөвшөөрсөн
                  </div>
                )}
                {inProgress && open && (
                  <div className="text-xs mt-2" style={{ color: "#24478F" }}>
                    Үргэлжлүүлэх
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function QuizTake({ setTab, activeQuiz, quizAnswers, setQuizAnswers, submitQuiz, studentUsername, studentSession }) {
  const questions = (activeQuiz?.questions || []).map(normalizeQuestion);
  const allAnswered = questions.every((q, i) => isQuestionAnswered(q, quizAnswers[i]));
  const durationMinutes = Number(activeQuiz?.durationMinutes) > 0 ? Number(activeQuiz.durationMinutes) : 30;
  const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60);
  const [leaveWarn, setLeaveWarn] = useState(false);
  const submittedRef = useRef(false);
  const submitQuizRef = useRef(submitQuiz);
  submitQuizRef.current = submitQuiz;
  const allowed = Boolean(activeQuiz) && (!studentSession || quizVisibleToStudent(activeQuiz, studentSession));

  useEffect(() => {
    if (!activeQuiz?.questions?.length) return;
    setQuizAnswers((prev) => {
      let changed = false;
      const next = { ...prev };
      activeQuiz.questions.forEach((raw, i) => {
        const q = normalizeQuestion(raw);
        if (q.type === "order" && !Array.isArray(next[i])) {
          next[i] = q.items.map((item, idx) => (typeof item.originalOptionIndex === "number" ? item.originalOptionIndex : idx));
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [activeQuiz?.id, setQuizAnswers]);

  useEffect(() => {
    if (studentSession && activeQuiz && !quizVisibleToStudent(activeQuiz, studentSession)) {
      setTab("quizzes");
      return undefined;
    }
    if (!activeQuiz?.isOpen) {
      if (activeQuiz && !submittedRef.current) {
        submittedRef.current = true;
        submitQuizRef.current({ force: true, closed: true });
      }
      return undefined;
    }
    submittedRef.current = false;
    const key = quizDeadlineKey(activeQuiz.id, studentUsername);
    let deadline = null;
    try {
      deadline = Number(sessionStorage.getItem(key));
    } catch {
      deadline = null;
    }
    if (!deadline || Number.isNaN(deadline) || deadline < Date.now()) {
      deadline = Date.now() + durationMinutes * 60 * 1000;
      try {
        sessionStorage.setItem(key, String(deadline));
      } catch {
        // ignore
      }
    }

    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0 && !submittedRef.current) {
        submittedRef.current = true;
        try {
          sessionStorage.removeItem(key);
        } catch {
          // ignore
        }
        submitQuizRef.current({ force: true });
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [activeQuiz?.id, activeQuiz?.isOpen, activeQuiz?.classId, activeQuiz?.grade, activeQuiz?.forGrade, durationMinutes, studentUsername, studentSession, setTab]);

  if (!activeQuiz || !allowed) return null;
  if (!activeQuiz.isOpen) return null;

  const urgent = secondsLeft <= 60;
  const inLastFiveMinutes = secondsLeft <= 5 * 60;
  const canSubmit = allAnswered && inLastFiveMinutes;
  const unansweredCount = questions.reduce((n, q, i) => n + (isQuestionAnswered(q, quizAnswers[i]) ? 0 : 1), 0);

  return (
    <div>
      <div
        className="sticky top-0 z-20 mb-4 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
        style={{
          background: urgent ? "#FBE7E4" : "#EAEFF8",
          border: "1px solid " + (urgent ? "#E8B4AB" : "#C9D4EA"),
        }}
      >
        <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: urgent ? "#9A3324" : "#24478F" }}>
          <Clock size={18} />
          Үлдсэн хугацаа
        </div>
        <div className="cn-hand text-3xl leading-none tabular-nums" style={{ color: urgent ? "#9A3324" : "#24478F" }}>
          {formatCountdown(secondsLeft)}
        </div>
      </div>

      <BackRow
        onBack={() => setLeaveWarn(true)}
        title={activeQuiz.title}
      />
      {leaveWarn ? (
        <NoticeModal
          title="Шалгалт үргэлжилж байна"
          text="Шалгалт эхэлсэн тул буцах боломжгүй. Шалгалтыг дуусгах эсвэл хугацаа дуусахыг хүлээнэ үү."
          onClose={() => setLeaveWarn(false)}
        />
      ) : null}
      <p className="text-xs mb-4" style={{ color: "#64748B" }}>
        Нийт хугацаа: {durationMinutes} минут. Нийт {quizTotalPoints(questions)} оноо. Цаг дуусмагц автоматаар илгээнэ.
        Илгээх товч бүх асуултад хариулж, сүүлийн 5 минут үлдсэн үед идэвхжинэ.
        Асуулт болон сонголтын дараалал сурагч бүрт өөр байна. Олон хариулттай асуултад бүх зөв сонголтыг тэмдэглэнэ. Харгалзуулахад мөр бүрт тохирох утгыг сонгоно. Эрэмбэлэхэд сумыг дарж дарааллыг засна. Зураг дээр дарж томруулж харна.
      </p>
      <div className="space-y-4">
        {questions.map((q, qi) => (
          <div key={qi} className="cn-card rounded-xl p-4">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="text-sm min-w-0 flex-1 flex items-start gap-1.5">
                <span className="font-semibold shrink-0">{qi + 1}.</span>
                <div className="min-w-0 flex-1">
                  {q.text ? <RichTextView html={q.text} /> : (q.imageUrl ? "Зургийг харна уу" : "")}
                </div>
              </div>
              <span
                className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded"
                style={{ background: "#EAEFF8", color: "#24478F" }}
              >
                {questionPoints(q)} оноо
              </span>
            </div>
            {q.imageUrl ? (
              <div className="mb-3">
                <ZoomableImage
                  src={q.imageUrl}
                  className="max-h-56 rounded-md object-contain border"
                  style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }}
                />
              </div>
            ) : null}
            {q.type === "open" ? (
              <textarea
                className="cn-textarea w-full px-3 py-2 text-sm"
                rows={3}
                placeholder="Хариултаа бичнэ үү"
                value={typeof quizAnswers[qi] === "string" ? quizAnswers[qi] : ""}
                onChange={(e) => setQuizAnswers((a) => ({ ...a, [qi]: e.target.value }))}
              />
            ) : q.type === "match" ? (
              <div className="space-y-2">
                {q.pairs.map((pair, pi) => {
                  const rights = matchRightsOf(q);
                  const selected = Array.isArray(quizAnswers[qi]) ? quizAnswers[qi][pi] : "";
                  return (
                    <div key={pi} className="grid sm:grid-cols-2 gap-2 items-start rounded-md p-2" style={{ border: "1px solid #E6EAF2" }}>
                      <div className="text-sm min-w-0">
                        <div className="text-xs mb-1" style={{ color: "#64748B" }}>{pi + 1}</div>
                        {optionHasContent(pair.left) ? <MathText text={pair.left.text} /> : null}
                        {pair.left.imageUrl ? (
                          <div className="mt-1">
                            <ZoomableImage src={pair.left.imageUrl} className="max-h-24 rounded object-contain border" style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }} />
                          </div>
                        ) : null}
                      </div>
                      <div className="space-y-1">
                        {rights.map((right, ri) => {
                          const active = selected === ri;
                          return (
                            <button
                              key={ri}
                              type="button"
                              onClick={() => setQuizAnswers((a) => {
                                const prev = Array.isArray(a[qi]) ? [...a[qi]] : Array(q.pairs.length).fill(undefined);
                                prev[pi] = ri;
                                return { ...a, [qi]: prev };
                              })}
                              className={"cn-option w-full rounded-md px-3 py-2 text-left text-sm" + (active ? " selected" : "")}
                            >
                              {optionHasContent(right) ? <MathText text={right.text} /> : null}
                              {right.imageUrl ? (
                                <span className="mt-1 inline-block">
                                  <ZoomableImage src={right.imageUrl} className="max-h-20 rounded object-contain border" style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }} />
                                </span>
                              ) : null}
                              {!optionHasContent(right) ? <span style={{ color: "#64748B" }}>—</span> : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : q.type === "order" ? (
              <div className="space-y-2">
                {orderItemsByAnswer(q, quizAnswers[qi]).map((item, pos, list) => (
                  <div key={`${item.originalOptionIndex ?? pos}-${pos}`} className="flex items-start gap-2 rounded-md p-2" style={{ border: "1px solid #E6EAF2" }}>
                    <span className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold mt-0.5" style={{ border: "1.5px solid #D5DCE8", color: "#64748B" }}>
                      {pos + 1}
                    </span>
                    <div className="min-w-0 flex-1 text-sm">
                      {optionHasContent(item) ? <MathText text={item.text} /> : null}
                      {item.imageUrl ? (
                        <div className="mt-1">
                          <ZoomableImage src={item.imageUrl} className="max-h-24 rounded object-contain border" style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }} />
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        className="cn-rich-tool"
                        disabled={pos === 0}
                        title="Дээш"
                        onClick={() => setQuizAnswers((a) => {
                          const current = Array.isArray(a[qi]) ? [...a[qi]] : q.items.map((it, i) => (typeof it.originalOptionIndex === "number" ? it.originalOptionIndex : i));
                          if (pos === 0) return a;
                          [current[pos - 1], current[pos]] = [current[pos], current[pos - 1]];
                          return { ...a, [qi]: current };
                        })}
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="cn-rich-tool"
                        disabled={pos === list.length - 1}
                        title="Доош"
                        onClick={() => setQuizAnswers((a) => {
                          const current = Array.isArray(a[qi]) ? [...a[qi]] : q.items.map((it, i) => (typeof it.originalOptionIndex === "number" ? it.originalOptionIndex : i));
                          if (pos >= current.length - 1) return a;
                          [current[pos + 1], current[pos]] = [current[pos], current[pos + 1]];
                          return { ...a, [qi]: current };
                        })}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="grid sm:grid-cols-2 gap-2">
              {q.options.map((opt, oi) => {
                const selected = q.type === "multi"
                  ? Array.isArray(quizAnswers[qi]) && quizAnswers[qi].includes(oi)
                  : quizAnswers[qi] === oi;
                const mark = q.type === "boolean" ? (oi === 0 ? "Ү" : "Х") : LETTERS[oi];
                return (
                <div
                  key={oi}
                  role="button"
                  tabIndex={0}
                  onClick={() => setQuizAnswers((a) => {
                    if (q.type === "multi") {
                      const prev = Array.isArray(a[qi]) ? a[qi] : [];
                      const next = prev.includes(oi) ? prev.filter((n) => n !== oi) : [...prev, oi];
                      return { ...a, [qi]: next };
                    }
                    return { ...a, [qi]: oi };
                  })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.currentTarget.click();
                    }
                  }}
                  className={"cn-option rounded-md px-3 py-2 text-left text-sm flex items-start gap-2 cursor-pointer" + (selected ? " selected" : "")}
                >
                  <span
                    className={"shrink-0 w-6 h-6 flex items-center justify-center text-xs font-semibold mt-0.5 " + (q.type === "multi" ? "rounded" : "rounded-full")}
                    style={{
                      border: "1.5px solid " + (selected ? "#24478F" : "#D5DCE8"),
                      color: selected ? "#24478F" : "#64748B",
                    }}
                  >
                    {mark}
                  </span>
                  <span className="min-w-0 flex-1">
                    {optionHasContent({ text: opt.text }) ? <MathText text={opt.text} className="block" /> : null}
                    {opt.imageUrl ? (
                      <span className="mt-1 inline-block max-w-full">
                        <ZoomableImage
                          src={opt.imageUrl}
                          className="max-h-28 rounded object-contain border"
                          style={{ borderColor: "#E6EAF2", background: "#FFFFFF" }}
                        />
                      </span>
                    ) : null}
                    {!optionHasContent(opt) ? <span style={{ color: "#64748B" }}>—</span> : null}
                  </span>
                </div>
                );
              })}
            </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-5">
        <button
          onClick={() => submitQuiz()}
          disabled={!canSubmit}
          className="cn-btn-primary rounded-md px-5 py-2.5 text-sm font-medium disabled:opacity-40 inline-flex items-center gap-2"
        >
          <Clock size={16} />
          Шалгалт дуусгах
          <span className="tabular-nums font-semibold">{formatCountdown(secondsLeft)}</span>
        </button>
        {!canSubmit ? (
          <p className="text-xs mt-2" style={{ color: "#64748B" }}>
            {!allAnswered ? `Бүрэн хариулаагүй асуулт: ${unansweredCount}. ` : ""}
            {!inLastFiveMinutes ? "Илгээх товч сүүлийн 5 минут үлдсэн үед идэвхжинэ." : "Бүх асуултад хариулсны дараа илгээнэ."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function QuizResultView({ setTab, quizResult, activeQuiz }) {
  if (!quizResult) return null;
  const pct = Math.round((quizResult.score / quizResult.total) * 100);
  const good = pct >= 60;
  const color = good ? "#2F6F4E" : "#9A3324";
  return (
    <div className="flex flex-col items-center justify-center py-10">
      <div className="cn-stamp w-40 h-40 flex flex-col items-center justify-center" style={{ color }}>
        <span className="cn-hand text-4xl">{pct}%</span>
        <span className="text-xs font-semibold mt-1">{quizResult.score}/{quizResult.total} оноо</span>
      </div>
      <p className="mt-6 text-sm text-center" style={{ color: "#64748B" }}>
        {quizResult.closed
          ? "Багш шалгалтыг хаасан тул хариулт автоматаар илгээгдлээ. "
          : quizResult.timedOut
            ? "Хугацаа дууссан тул шалгалт автоматаар илгээгдлээ. "
            : ""}
        {good ? "Сайн байна! Үргэлжлүүлээрэй." : "Үр дүнгээ нүүр хуудаснаас харна уу."} — {activeQuiz?.title}
      </p>
      <div className="flex gap-3 mt-5">
        <button onClick={() => setTab("home")} className="cn-btn-primary rounded-md px-4 py-2 text-sm">Нүүр хуудас</button>
      </div>
    </div>
  );
}

function MyScores({ myAttempts }) {
  return (
    <div>
      {myAttempts.length === 0 ? (
        <EmptyState text="Та одоогоор шалгалт өгөөгүй байна." />
      ) : (
        <div className="space-y-2">
          {myAttempts.map((a) => {
            const pct = Math.round((a.score / a.total) * 100);
            return (
              <div key={a.id} className="cn-card rounded-lg p-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {pct >= 60 ? <CheckCircle2 size={16} color="#2F6F4E" /> : <XCircle size={16} color="#9A3324" />}
                  <span className="cn-tag">{a.subject}</span>
                  <span className="text-sm font-medium">{a.quizTitle}</span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold" style={{ color: pct >= 60 ? "#2F6F4E" : "#9A3324" }}>{a.score}/{a.total} ({pct}%)</div>
                  <div className="text-xs" style={{ color: "#64748B" }}>{fmtDate(a.date)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="cn-card rounded-xl p-8 text-center text-sm" style={{ color: "#64748B", borderStyle: "dashed" }}>
      {text}
    </div>
  );
}
