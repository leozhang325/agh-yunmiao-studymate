import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const K = Symbol.for('TypeBox.Kind');

function obj(properties, required = []) {
  return { [K]: 'Object', type: 'object', properties, required, additionalProperties: false };
}
function str(description = '') {
  return { [K]: 'String', type: 'string', description };
}
function bool(description = '') {
  return { [K]: 'Boolean', type: 'boolean', description };
}
function int(description = '', minimum, maximum) {
  const schema = { [K]: 'Integer', type: 'integer', description };
  if (minimum !== undefined) schema.minimum = minimum;
  if (maximum !== undefined) schema.maximum = maximum;
  return schema;
}
function defaultWorkspace() {
  return path.join(os.homedir(), 'StudyMate');
}
function resolveWorkspace(value) {
  const base = value && String(value).trim() ? String(value).trim() : defaultWorkspace();
  return path.resolve(base);
}
function slug(value) {
  const raw = String(value || '').trim().toLowerCase();
  const cleaned = raw.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return cleaned || 'study';
}
async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function ok(text) {
  return { content: [{ type: 'text', text: String(text) }] };
}
function fail(err) {
  return { content: [{ type: 'text', text: 'StudyMate 执行失败: ' + (err && err.message ? err.message : String(err)) }], isError: true };
}
async function run(fn) {
  try {
    return ok(await fn());
  } catch (err) {
    return fail(err);
  }
}

async function statusText(args) {
  const workspace = resolveWorkspace(args.workspace);
  const data = await readJson(path.join(workspace, 'subjects.json'), { subjects: [] });
  const subjects = Array.isArray(data.subjects) ? data.subjects : [];
  let entries = [];
  try {
    entries = await fs.readdir(workspace, { withFileTypes: true });
  } catch {}
  const dirCount = entries.filter((entry) => entry.isDirectory()).length;
  const fileCount = entries.filter((entry) => entry.isFile()).length;
  const lines = [
    'StudyMate 状态',
    '工作区: ' + workspace,
    '科目记录: ' + subjects.length,
    '顶层目录: ' + dirCount,
    '顶层文件: ' + fileCount
  ];
  if (subjects.length) {
    lines.push('科目列表:');
    for (const item of subjects.slice(0, 20)) {
      const name = typeof item === 'string' ? item : (item.name || item.title || item.id || '未命名');
      lines.push('- ' + name);
    }
    if (subjects.length > 20) lines.push('- 其余 ' + (subjects.length - 20) + ' 项未展开');
  } else {
    lines.push('还没有科目记录。可以用 agh_studymate_plan 创建第一份学习计划。');
  }
  return lines.join('\n');
}

function planSteps(topic) {
  return [
    { id: 1, title: '诊断起点', detail: '确认「' + topic + '」的已有基础、目标与可用时间。' },
    { id: 2, title: '建立概念地图', detail: '列出「' + topic + '」的核心概念、前置关系与学习顺序。' },
    { id: 3, title: '示例与讲解', detail: '围绕「' + topic + '」准备分步示例、反例和常见误区。' },
    { id: 4, title: '刻意练习', detail: '为「' + topic + '」设计由浅入深的练习题并记录错误类型。' },
    { id: 5, title: '项目与复盘', detail: '完成一个可运行的小项目，复盘「' + topic + '」的掌握情况。' }
  ];
}
async function createPlan(args) {
  const topic = String(args.topic || '').trim();
  if (!topic) throw new Error('缺少 topic');
  const level = args.level ? String(args.level) : '未指定';
  const goal = args.goal ? String(args.goal) : '未指定';
  const workspace = resolveWorkspace(args.workspace);
  const id = slug(topic);
  const dir = path.join(workspace, 'plans');
  await fs.mkdir(dir, { recursive: true });
  const now = new Date().toISOString();
  const plan = { id, topic, level, goal, createdAt: now, steps: planSteps(topic) };
  const jsonFile = path.join(dir, id + '.json');
  const mdFile = path.join(dir, id + '.md');
  await fs.writeFile(jsonFile, JSON.stringify(plan, null, 2), 'utf8');
  const md = [
    '# 学习计划: ' + topic,
    '',
    '- 水平: ' + level,
    '- 目标: ' + goal,
    '- 创建时间: ' + now,
    '',
    '## 路线',
    ...plan.steps.map((step) => step.id + '. **' + step.title + '** — ' + step.detail),
    '',
    '## 下一步',
    '用 agh_studymate_lesson 生成第一节课，或用 agh_studymate_quiz 做一次起点测验。'
  ].join('\n');
  await fs.writeFile(mdFile, md, 'utf8');
  return '已创建学习计划「' + topic + '」。\n计划文件: ' + jsonFile + '\n说明文件: ' + mdFile + '\n\n' + md;
}

function lessonMarkdown(topic, level, focus) {
  const focusText = focus || '核心概念与可运行示例';
  return [
    '# ' + topic + ' 第一课',
    '',
    '- 水平: ' + level,
    '- 重点: ' + focusText,
    '',
    '## 学习目标',
    '学完本课后，你能用自己的话解释「' + topic + '」的核心概念，并完成一个最小可运行示例。',
    '',
    '## 核心概念',
    '把「' + topic + '」拆成输入、处理、输出三个部分。先写出每个部分的边界，再讨论它们之间的关系。',
    '',
    '## 分步示例',
    '1. 写出最小问题。',
    '2. 手动执行一遍。',
    '3. 把步骤改写成可运行代码或可检验的推理。',
    '4. 改变一个条件，观察结果如何变化。',
    '',
    '## 常见误区',
    '- 只记结论，不追踪每一步的依据。',
    '- 跳过边界条件，直接处理一般情况。',
    '- 把示例当成证明，没有独立练习。',
    '',
    '## 练习',
    '1. 用一句话说明「' + topic + '」解决什么问题。',
    '2. 给「' + topic + '」构造一个反例或边界情况。',
    '3. 写出一个最小示例并解释每一步。',
    '',
    '## 小项目',
    '围绕「' + topic + '」做一个可以运行、可以展示、可以复盘的小项目。',
    '',
    '## 复盘',
    '记录卡住的位置、错误类型和下一次要补的前置知识。'
  ].join('\n');
}
async function createLesson(args) {
  const topic = String(args.topic || '').trim();
  if (!topic) throw new Error('缺少 topic');
  const level = args.level ? String(args.level) : '未指定';
  const focus = args.focus ? String(args.focus) : '';
  const workspace = resolveWorkspace(args.workspace);
  const md = lessonMarkdown(topic, level, focus);
  const save = args.save !== false;
  let file = '';
  if (save) {
    const dir = path.join(workspace, 'lessons');
    await fs.mkdir(dir, { recursive: true });
    file = path.join(dir, slug(topic) + '.md');
    await fs.writeFile(file, md, 'utf8');
  }
  return save ? '已生成课程「' + topic + '」。\n文件: ' + file + '\n\n' + md : md;
}

function quizMarkdown(topic, count, difficulty) {
  const n = Math.max(1, Math.min(20, Number(count) || 5));
  const lines = ['# ' + topic + ' 练习', '', '- 难度: ' + difficulty, '- 题量: ' + n, ''];
  for (let i = 1; i <= n; i += 1) {
    lines.push('## 第 ' + i + ' 题');
    lines.push('请解释「' + topic + '」中的一个关键步骤，并给出一个最小例子。');
    lines.push('');
  }
  lines.push('## 参考答案要点');
  lines.push('回答应包含「' + topic + '」的定义、步骤、边界情况和独立例子。');
  return lines.join('\n');
}
async function createQuiz(args) {
  const topic = String(args.topic || '').trim();
  if (!topic) throw new Error('缺少 topic');
  const count = args.count === undefined ? 5 : Number(args.count);
  const difficulty = args.difficulty ? String(args.difficulty) : '基础';
  const workspace = resolveWorkspace(args.workspace);
  const md = quizMarkdown(topic, count, difficulty);
  const dir = path.join(workspace, 'quizzes');
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(dir, slug(topic) + '-' + stamp + '.md');
  await fs.writeFile(file, md, 'utf8');
  return '已生成练习「' + topic + '」。\n文件: ' + file + '\n\n' + md;
}

async function listFiles(dir, depth = 0) {
  if (depth > 3) return [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const entry of entries) {
    if (entry.name === 'export' || entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await listFiles(full, depth + 1);
      out.push(...nested);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}
async function exportStudy(args) {
  const workspace = resolveWorkspace(args.workspace);
  const files = await listFiles(workspace);
  const outDir = path.join(workspace, 'export');
  await fs.mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, 'index.md');
  const lines = ['# StudyMate 导出', '', '工作区: ' + workspace, '文件数: ' + files.length, ''];
  for (const file of files.slice(0, 500)) {
    lines.push('- ' + path.relative(workspace, file));
  }
  if (files.length > 500) lines.push('- 其余 ' + (files.length - 500) + ' 个文件未展开');
  const md = lines.join('\n');
  await fs.writeFile(outFile, md, 'utf8');
  return '已导出学习资料清单。\n文件: ' + outFile + '\n\n' + md;
}

const workspaceProp = str('可选，学习工作区目录；默认是主目录下的 StudyMate 目录。');
const statusParams = obj({ workspace: workspaceProp }, []);
const planParams = obj({
  topic: str('要学习的主题。'),
  level: str('当前水平。'),
  goal: str('学习目标。'),
  workspace: workspaceProp
}, ['topic']);
const lessonParams = obj({
  topic: str('课程主题。'),
  level: str('当前水平。'),
  focus: str('本课重点。'),
  save: bool('是否写入课程文件，默认 true。'),
  workspace: workspaceProp
}, ['topic']);
const quizParams = obj({
  topic: str('练习主题。'),
  count: int('题目数量，1 到 20。', 1, 20),
  difficulty: str('难度描述。'),
  workspace: workspaceProp
}, ['topic']);
const exportParams = obj({ workspace: workspaceProp }, []);

export const main = {
  apply(ctx) {
    ctx.tools.register({
      name: 'agh_studymate_status',
      description: '查看 StudyMate 学习工作区的科目、文件和当前状态。',
      parameters: statusParams,
      meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false },
      execute: async (args = {}) => run(() => statusText(args))
    });
    ctx.tools.register({
      name: 'agh_studymate_plan',
      description: '创建一份 StudyMate 学习计划并写入工作区。',
      parameters: planParams,
      meta: { isReadOnly: false, isDestructive: true, isConcurrencySafe: false, isOpenWorld: false },
      execute: async (args = {}) => run(() => createPlan(args))
    });
    ctx.tools.register({
      name: 'agh_studymate_lesson',
      description: '生成一节 StudyMate 课程，默认写入工作区。',
      parameters: lessonParams,
      meta: { isReadOnly: false, isDestructive: true, isConcurrencySafe: false, isOpenWorld: false },
      execute: async (args = {}) => run(() => createLesson(args))
    });
    ctx.tools.register({
      name: 'agh_studymate_quiz',
      description: '生成 StudyMate 练习并写入工作区。',
      parameters: quizParams,
      meta: { isReadOnly: false, isDestructive: true, isConcurrencySafe: false, isOpenWorld: false },
      execute: async (args = {}) => run(() => createQuiz(args))
    });
    ctx.tools.register({
      name: 'agh_studymate_export',
      description: '把 StudyMate 学习工作区的文件清单导出为 Markdown。',
      parameters: exportParams,
      meta: { isReadOnly: false, isDestructive: true, isConcurrencySafe: false, isOpenWorld: false },
      execute: async (args = {}) => run(() => exportStudy(args))
    });
  }
};

function aghToolResult(value) {
  if (value && typeof value === 'object' && Array.isArray(value.content)) {
    const blocks = value.content.filter((block) => block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    if (blocks.length === value.content.length && blocks.length > 0) {
      const result = { content: blocks.map((block) => ({ type: 'text', text: block.text })) }
      if (value.isError === true || value.ok === false) result.isError = true
      return result
    }
  }
  const text = typeof value === 'string' ? value : value && typeof value === 'object' && typeof value.text === 'string' ? value.text : value == null ? '' : JSON.stringify(value)
  const failed = !String(text).trim() || (value && typeof value === 'object' && (value.ok === false || value.isError === true))
  return { content: [{ type: 'text', text: String(text || 'tool returned no text') }], ...(failed ? { isError: true } : {}) }
}
function aghCompleteExecute(run) {
  if (typeof run !== 'function' || run.aghToolResult === true) return run
  async function wrapped(args, ctx) {
    try {
      return aghToolResult(await run.call(this, args, ctx))
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error)
      return { content: [{ type: 'text', text: text || 'tool failed' }], isError: true }
    }
  }
  wrapped.aghToolResult = true
  return wrapped
}
function aghCompleteSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return schema
  const Kind = Symbol.for('TypeBox.Kind')
  if (typeof schema[Kind] === 'string') return schema
  const kind = { object: 'Object', string: 'String', boolean: 'Boolean', number: 'Number', integer: 'Integer', array: 'Array', null: 'Null' }[schema.type]
  if (!kind) return schema
  const next = { ...schema, [Kind]: kind }
  if (kind === 'Object' && next.properties && typeof next.properties === 'object') {
    next.properties = Object.fromEntries(Object.entries(next.properties).map(([key, value]) => [key, aghCompleteSchema(value)]))
  }
  if (kind === 'Array' && next.items && typeof next.items === 'object') next.items = aghCompleteSchema(next.items)
  return next
}
function aghCompleteToolMeta(tool) {
  if (!tool || typeof tool !== 'object') return tool
  const meta = { ...(tool.meta && typeof tool.meta === 'object' ? tool.meta : {}) }
  if (typeof meta.isReadOnly !== 'boolean') meta.isReadOnly = false
  if (typeof meta.isDestructive !== 'boolean') meta.isDestructive = meta.isReadOnly !== true
  if (meta.isReadOnly === true) meta.isDestructive = false
  if (typeof meta.isConcurrencySafe !== 'boolean') meta.isConcurrencySafe = meta.isReadOnly === true && meta.isDestructive === false
  if (typeof meta.isOpenWorld !== 'boolean') meta.isOpenWorld = false
  if (meta.replay !== 'safe' && meta.replay !== 'never' && meta.replay !== 'idempotent') meta.replay = meta.isReadOnly === true ? 'safe' : 'never'
  if (meta.replay === 'safe' && meta.isReadOnly !== true) meta.replay = 'never'
  const parameters = aghCompleteSchema(tool.parameters)
  const inputSchema = aghCompleteSchema(tool.inputSchema)
  const execute = aghCompleteExecute(tool.execute)
  const handler = aghCompleteExecute(tool.handler)
  return { ...tool, meta, ...(parameters ? { parameters } : {}), ...(inputSchema ? { inputSchema } : {}), ...(execute ? { execute } : {}), ...(handler ? { handler } : {}) }
}
function aghArmToolContext(ctx) {
  if (!ctx?.tools || typeof ctx.tools.register !== 'function') return ctx
  const register = ctx.tools.register.bind(ctx.tools)
  return { ...ctx, tools: { ...ctx.tools, register(tool) { return register(aghCompleteToolMeta(tool)) } } }
}
{
  const plugin = main
  const call = typeof plugin === 'function' ? plugin : plugin && plugin.apply
  if (typeof call === 'function' && call.aghToolMeta !== true) {
    function wrapped(ctx) { return call.call(this, aghArmToolContext(ctx)) }
    wrapped.aghToolMeta = true
    if (typeof plugin === 'function') Object.defineProperty(plugin, 'apply', { value: wrapped, configurable: true, writable: true })
    else plugin.apply = wrapped
  }
}
