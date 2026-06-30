const API_BASE = "http://127.0.0.1:8000";
function cleanDisplayText(value) {
  if (!value) {
    return "";
  }

  return String(value)
    .replace(/sigma \(.*?\)/gi, "sigma (σ)")
    .replace(/pi \(.*?\)/gi, "pi (π)")
    .replace(/▮/g, "")
    .replace(/�/g, "")
    .replace(/\s+/g, " ")
    .trim();
}


function getQuestionNumberFromReport(report) {
  if (report.question_number) {
    return String(report.question_number);
  }

  const match = String(report.question_id || "").match(/_Q(\d{1,2})$/i);

  if (match) {
    return String(parseInt(match[1], 10));
  }

  return "";
}


function removeLeadingQuestionNumber(text, questionNumber) {
  let cleaned = cleanDisplayText(text);

  const number = String(questionNumber || "").trim();

  if (number) {
    const patterns = [
      new RegExp(`^\\s*Q?${number}\\s+`, "i"),
      new RegExp(`^\\s*Q?${number}[.)、:：-]\\s*`, "i"),
      new RegExp(`^\\s*Question\\s+${number}\\s+`, "i")
    ];

    patterns.forEach((pattern) => {
      cleaned = cleaned.replace(pattern, "");
    });
  }

  // fallback：即使没有 question_number，也删除开头孤立题号
  cleaned = cleaned.replace(/^\s*\d{1,2}\s+(?=[A-Z(])/g, "");

  return cleaned.trim();
}

const questionInput = document.getElementById("questionInput");
const loadButton = document.getElementById("loadButton");

const agentStepsEl = document.getElementById("agentSteps");
const questionTitleEl = document.getElementById("questionTitle");
const officialAnswerEl = document.getElementById("officialAnswer");
const questionTextEl = document.getElementById("questionText");
const optionsEl = document.getElementById("options");
const knowledgePointsEl = document.getElementById("knowledgePoints");
const questionGoalEl = document.getElementById("questionGoal");
const teacherExplanationEl = document.getElementById("teacherExplanation");
const decisivePointEl = document.getElementById("decisivePoint");
const commonTrapsEl = document.getElementById("commonTraps");
const examinerIntentEl = document.getElementById("examinerIntent");
const learningMapEl = document.getElementById("learningMap");
const examStrategyEl = document.getElementById("examStrategy");
const similarQuestionsEl = document.getElementById("similarQuestions");
const sourceTraceEl = document.getElementById("sourceTrace");
const curriculumAlignmentEl = document.getElementById("curriculumAlignment");
const paperSelect = document.getElementById("paperSelect");
const visualNoticeEl = document.getElementById("visualNotice");
const imageUpload = document.getElementById("imageUpload");
const imagePreview = document.getElementById("imagePreview");
const ocrQueryInput = document.getElementById("ocrQueryInput");
const analyzeImageButton = document.getElementById("analyzeImageButton");
const pipelineStatusEl = document.getElementById("pipelineStatus");
const searchResultsEl = document.getElementById("searchResults");
const navPaperSelect = document.getElementById("navPaperSelect");
const openSelectedPaperButton = document.getElementById("openSelectedPaperButton");
let currentPaperId = "";

function renderAgentSteps(steps) {
  agentStepsEl.innerHTML = "";

  steps.forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    agentStepsEl.appendChild(li);
  });
}

function renderOptions(options) {
  optionsEl.innerHTML = "";

  const labels = ["A", "B", "C", "D"];

  labels.forEach((label) => {
    if (options[label]) {
      const item = document.createElement("div");
      item.className = "option";
      item.textContent = `${label}. ${options[label]}`;
      optionsEl.appendChild(item);
    }
  });

  if (optionsEl.innerHTML === "") {
    optionsEl.textContent = "No structured options available.";
  }
}

function renderKnowledgePoints(points) {
  knowledgePointsEl.innerHTML = "";

  points.forEach((point) => {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = point;
    knowledgePointsEl.appendChild(tag);
  });

  if (points.length === 0) {
    knowledgePointsEl.textContent = "No knowledge points available.";
  }
}

async function loadPapers() {
  const response = await fetch(`${API_BASE}/papers`);

  if (!response.ok) {
    alert("Failed to load papers.");
    return;
  }

  const data = await response.json();

  paperSelect.innerHTML = "";

  if (navPaperSelect) {
    navPaperSelect.innerHTML = "";
  }

  data.papers.forEach((paper) => {
    const label = `${paper.paper_label} | ${paper.question_count} questions`;

    const option = document.createElement("option");
    option.value = paper.paper_id;
    option.textContent = label;
    paperSelect.appendChild(option);

    if (navPaperSelect) {
      const navOption = document.createElement("option");
      navOption.value = paper.paper_id;
      navOption.textContent = label;
      navPaperSelect.appendChild(navOption);
    }
  });

  currentPaperId = data.default_paper_id || data.papers[0]?.paper_id || "";

  paperSelect.value = currentPaperId;

  if (navPaperSelect) {
    navPaperSelect.value = currentPaperId;
  }
}


function normalizeQuestionRequest(questionId) {
  const value = questionId.trim().toLowerCase();

  const shortMatch = value.match(/^q(\d{1,2})$/);

  if (shortMatch && currentPaperId) {
    const questionNumber = shortMatch[1].padStart(2, "0");
    return `${currentPaperId}_Q${questionNumber}`;
  }

  return value;
}



function renderReport(data) {
  const report = data.report;

  renderAgentSteps(data.agent_steps || []);

  const questionNumber = getQuestionNumberFromReport(report);

  const cleanTitlePaper =
    report.paper_label ||
    report.metadata?.paper_label ||
    report.question_id?.split("_Q")[0] ||
    "";

  // 顶部标题和答案卡保留
  questionTitleEl.textContent = questionNumber
    ? `${cleanTitlePaper} · Q${questionNumber}`
    : (report.question_id || "Question");

  officialAnswerEl.textContent = report.official_answer || "-";

  // 你的 HTML 里报告主体容器叫 .grid，不是 .main-grid
  const reportGrid = document.querySelector(".grid");
  reportGrid.innerHTML = "";

  const questionText = removeLeadingQuestionNumber(
    report.question_text || "",
    questionNumber
  );

  const optionsHtml = Object.entries(report.options || {})
    .map(([label, value]) => `
      <div class="option">${label}. ${cleanDisplayText(value)}</div>
    `)
    .join("");

  const knowledgeHtml = (report.knowledge_points || [])
    .map((point) => `<span class="tag">${cleanDisplayText(point)}</span>`)
    .join("");

  const learningMapHtml = (report.learning_map || [])
    .map((item, index, arr) => `
      <span class="path-node">${cleanDisplayText(item)}</span>
      ${index < arr.length - 1 ? `<span class="path-arrow">→</span>` : ""}
    `)
    .join("");

  const teacherStrategy = report.teacher_strategy || {};

  const strategyRulesHtml = (report.strategy_rule_hits || [])
    .slice(0, 4)
    .map((item) => `
      <details class="similar-details">
        <summary>
          <span class="similar-title">
            ${cleanDisplayText(item.module || "strategy")} · ${cleanDisplayText(item.rule_id || "rule")}
          </span>
          <span class="similar-meta">
            命中分数：${item.match_score ?? "-"}
          </span>
        </summary>
        <div class="similar-body">
          <p><strong>触发条件：</strong>${cleanDisplayText(item.trigger) || "暂未标注"}</p>
          <p><strong>策略规则：</strong>${cleanDisplayText(item.strategy) || "暂未标注"}</p>
          ${
            item.exam_preference
              ? `<p><strong>考试偏好：</strong>${cleanDisplayText(item.exam_preference)}</p>`
              : ""
          }
          ${
            item.observation
              ? `<p><strong>实验现象：</strong>${cleanDisplayText(item.observation)}</p>`
              : ""
          }
        </div>
      </details>
    `)
    .join("");

  const similarHtml = (report.similar_questions || [])
    .slice(0, 4)
    .map((item) => {
      const similarQuestionNumber =
        item.question_number ||
        (String(item.question_id || "").match(/_Q(\d{1,2})$/i)?.[1]);

      return `
        <details class="similar-details">
          <summary>
            <span class="similar-title">${cleanDisplayText(item.question_id)} · ${cleanDisplayText(item.exam_pattern)}</span>
            <span class="similar-meta">${cleanDisplayText(item.reason)} ｜ 答案：${item.official_answer || "-"}</span>
          </summary>
          <div class="similar-body">
            <p><strong>题目预览：</strong>${removeLeadingQuestionNumber(item.question_text || "", similarQuestionNumber)}</p>
            <p><strong>题目目标：</strong>${cleanDisplayText(item.question_goal) || "暂未标注"}</p>
            <p><strong>决定性点：</strong>${cleanDisplayText(item.decisive_point) || "暂未标注"}</p>
            <p><strong>易错点：</strong>${cleanDisplayText(item.common_traps) || "暂未标注"}</p>
            <button class="open-report-button" data-open-question="${item.question_id}">打开完整报告</button>
          </div>
        </details>
      `;
    })
    .join("");

  const sourceTraceHtml = (report.source_trace || [])
    .map((item) => `
      <div class="source-item">
        <strong>${cleanDisplayText(item.source_type)} · ${cleanDisplayText(item.status)}</strong>
        <p>${cleanDisplayText(item.usage)}</p>
      </div>
    `)
    .join("");

  reportGrid.innerHTML = `
    <section class="card wide industrial-section">
      <p class="eyebrow">Input Layer</p>
      <h3>题目理解</h3>

      <div class="mini-grid">
        <div>
          <strong>当前题目</strong>
          <p>${cleanTitlePaper} · Q${questionNumber || "-"}</p>
        </div>
        <div>
          <strong>官方答案</strong>
          <p class="answer-inline">${report.official_answer || "-"}</p>
        </div>
      </div>

      <h4>Question Text</h4>
      <p>${cleanDisplayText(questionText)}</p>

      ${
        report.has_visual
          ? `<p class="visual-notice">这是一道依赖图表/图片的题目，当前 MVP 已保留 visual-dependent 标记，后续接入图片切片与图像理解。</p>`
          : ""
      }

      <h4>Options</h4>
      <div>${optionsHtml || "暂无结构化选项"}</div>

      <h4>Knowledge Points</h4>
      <div>${knowledgeHtml || "暂无考点标签"}</div>

      ${
        learningMapHtml
          ? `
            <h4>Learning Map</h4>
            <div class="learning-path">${learningMapHtml}</div>
          `
          : ""
      }
    </section>

    <section class="card wide industrial-section">
      <p class="eyebrow">Core Explanation Layer</p>
      <h3>标准解析</h3>

      <div class="core-answer-box">
        <span>Official Answer</span>
        <strong>${report.official_answer || "-"}</strong>
      </div>

      <h4>这题到底在问什么</h4>
      <p>${cleanDisplayText(report.question_goal) || "暂未标注"}</p>

      <h4>老师讲解</h4>
      <p>${cleanDisplayText(report.teacher_explanation) || "暂无 teacher explanation"}</p>

      <div class="mini-grid">
        <div>
          <h4>决定性点</h4>
          <p>${cleanDisplayText(report.decisive_point) || "暂未标注"}</p>
        </div>
        <div>
          <h4>常见陷阱</h4>
          <p>${cleanDisplayText(report.common_traps) || "暂未标注"}</p>
        </div>
      </div>

      <h4>Examiner Intent</h4>
      <p>${cleanDisplayText(report.examiner_intent) || "暂未标注"}</p>
    </section>

    <section class="card wide industrial-section">
      <p class="eyebrow">Exam Intelligence Layer</p>
      <h3>考试策略</h3>

      <div class="strategy-item">
        <strong>Exam Shortcut</strong>
        <p>${cleanDisplayText(teacherStrategy.exam_shortcut) || "暂未标注"}</p>
      </div>

      <div class="strategy-item">
        <strong>Marking Logic</strong>
        <p>${cleanDisplayText(teacherStrategy.mark_scheme_preference || report.mark_scheme_preference) || "暂未标注"}</p>
      </div>

      <div class="strategy-item">
        <strong>Student Trap</strong>
        <p>${cleanDisplayText(teacherStrategy.student_trap || report.student_trap) || "暂未标注"}</p>
      </div>

      <div class="strategy-item">
        <strong>Score Strategy</strong>
        <p>${cleanDisplayText(teacherStrategy.score_strategy || report.score_strategy) || "暂未标注"}</p>
      </div>

      <div class="strategy-item">
        <strong>Confidence Builder</strong>
        <p>${cleanDisplayText(teacherStrategy.confidence_builder) || "暂未标注"}</p>
      </div>

      ${
        strategyRulesHtml
          ? `
            <h4>Matched Strategy Rules</h4>
            ${strategyRulesHtml}
          `
          : ""
      }
    </section>

    <section class="card wide industrial-section collapsed-section">
      <details>
        <summary>展开：相似题与来源追踪</summary>

        <h4>Similar Exam Patterns</h4>
        ${similarHtml || "<p>当前 MVP 数据集中暂未找到高置信相似题。</p>"}

        <h4>Source Trace</h4>
        ${sourceTraceHtml || "<p>暂无来源追踪。</p>"}
      </details>
    </section>
  `;

  document.querySelectorAll("[data-open-question]").forEach((button) => {
    button.addEventListener("click", () => {
      const questionId = button.getAttribute("data-open-question");
      questionInput.value = questionId;
      loadQuestion(questionId);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}


async function runDemoPipeline() {
  const query = ocrQueryInput.value.trim();

  if (!query) {
    alert("Please enter OCR/text query for this MVP demo.");
    return;
  }

  analyzeImageButton.disabled = true;
  analyzeImageButton.textContent = "Analyzing...";

  searchResultsEl.innerHTML = "";

  setPipelineStatus([
    { label: "Image received / text query accepted", done: true },
    { label: "OCR text prepared", done: false },
    { label: "Searching structured question bank", done: false },
    { label: "Ranking candidate questions", done: false },
    { label: "Opening best matched Exam Intelligence Report", done: false }
  ]);

  await wait(400);

  setPipelineStatus([
    { label: "Image received / text query accepted", done: true },
    { label: "OCR text prepared", done: true },
    { label: "Searching structured question bank", done: false },
    { label: "Ranking candidate questions", done: false },
    { label: "Opening best matched Exam Intelligence Report", done: false }
  ]);

  const response = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query)}&limit=5`);

  if (!response.ok) {
    analyzeImageButton.disabled = false;
    analyzeImageButton.textContent = "Analyze Question";
    alert("Search failed. Please check whether the FastAPI backend is running on port 8000.");
    return;
  }

  const data = await response.json();

  setPipelineStatus([
    { label: "Image received / text query accepted", done: true },
    { label: "OCR text prepared", done: true },
    { label: "Searching structured question bank", done: true },
    { label: "Ranking candidate questions", done: false },
    { label: "Opening best matched Exam Intelligence Report", done: false }
  ]);

  renderSearchResults(data.results || []);

  await wait(400);

  if (data.results && data.results.length > 0) {
    const bestMatch = data.results[0];

    setPipelineStatus([
      { label: "Image received / text query accepted", done: true },
      { label: "OCR text prepared", done: true },
      { label: "Searching structured question bank", done: true },
      { label: "Ranking candidate questions", done: true },
      { label: `Best match found: ${bestMatch.question_id}`, done: true }
    ]);

    questionInput.value = bestMatch.question_id;
    await loadQuestion(bestMatch.question_id);
  } else {
    setPipelineStatus([
      { label: "Image received / text query accepted", done: true },
      { label: "OCR text prepared", done: true },
      { label: "Searching structured question bank", done: true },
      { label: "No confident match found in current MVP bank", done: true },
      { label: "Try a more specific keyword query", done: false }
    ]);
  }

  analyzeImageButton.disabled = false;
  analyzeImageButton.textContent = "Analyze Question";
}


function renderSearchResults(results) {
  searchResultsEl.innerHTML = "";

  if (!results || results.length === 0) {
    searchResultsEl.textContent = "No matching question found in the current MVP bank.";
    return;
  }

  results.forEach((item, index) => {
    const block = document.createElement("div");
    block.className = "search-result-item";

    const title = document.createElement("strong");
    title.textContent = `${index + 1}. ${item.paper_label} · Q${item.question_number} | ${item.question_id}`;

    const meta = document.createElement("p");
    meta.textContent = `Answer: ${item.official_answer} | Difficulty: ${item.difficulty_score || "-"} / ${item.difficulty_label || "unrated"} | Match score: ${item.match_score}`;
    const tags = document.createElement("p");
    tags.textContent = `Topics: ${(item.knowledge_points || []).join(", ")}`;

    const button = document.createElement("button");
    button.textContent = "Open Report";
    button.addEventListener("click", () => {
      questionInput.value = item.question_id;
      loadQuestion(item.question_id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    block.appendChild(title);
    block.appendChild(meta);
    block.appendChild(tags);
    block.appendChild(button);

    searchResultsEl.appendChild(block);
  });
}

async function loadQuestion(questionId) {
  const normalizedQuestionId = normalizeQuestionRequest(questionId);

  if (!normalizedQuestionId) {
    return;
  }

  const response = await fetch(`${API_BASE}/demo/${normalizedQuestionId}`);

  if (!response.ok) {
    alert(`Failed to load ${normalizedQuestionId}`);
    return;
  }

  const data = await response.json();
  renderReport(data);
}

function normalizeOcrText(text) {
  if (!text) {
    return "";
  }

  return String(text)
    .replace(/[|]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/([A-Za-z])\s+([0-9])/g, "$1$2")
    .replace(/([0-9])\s+([A-Za-z])/g, "$1$2")
    .trim();
}


async function runOcrFromImage(file) {
  if (!window.Tesseract) {
    setPipelineStatus([
      { label: "Image uploaded and preview generated", done: true },
      { label: "OCR library failed to load", done: false },
      { label: "Use OCR/Text Query manually, then click Search", done: false }
    ]);
    return;
  }

  setPipelineStatus([
    { label: "Image uploaded and preview generated", done: true },
    { label: "Running OCR in browser...", done: false },
    { label: "Preparing search query...", done: false },
    { label: "Searching question bank...", done: false }
  ]);

  try {
    const result = await window.Tesseract.recognize(file, "eng", {
      logger: (message) => {
        if (message.status === "recognizing text") {
          const percent = Math.round((message.progress || 0) * 100);

          setPipelineStatus([
            { label: "Image uploaded and preview generated", done: true },
            { label: `Running OCR in browser: ${percent}%`, done: false },
            { label: "Preparing search query...", done: false },
            { label: "Searching question bank...", done: false }
          ]);
        }
      }
    });

    const ocrText = normalizeOcrText(result.data.text);

    if (!ocrText) {
      setPipelineStatus([
        { label: "Image uploaded and preview generated", done: true },
        { label: "OCR finished but text was unclear", done: false },
        { label: "Please type keywords manually in OCR/Text Query", done: false }
      ]);
      return;
    }

    ocrQueryInput.value = ocrText;

    setPipelineStatus([
      { label: "Image uploaded and preview generated", done: true },
      { label: "OCR text extracted", done: true },
      { label: "OCR/Text Query filled automatically", done: true },
      { label: "Searching question bank...", done: false }
    ]);

    await runDemoPipeline();
  } catch (error) {
    console.error(error);

    setPipelineStatus([
      { label: "Image uploaded and preview generated", done: true },
      { label: "OCR failed in this browser session", done: false },
      { label: "Use OCR/Text Query manually, then click Search", done: false }
    ]);
  }
}


loadButton.addEventListener("click", () => {
  loadQuestion(questionInput.value);
});


paperSelect.addEventListener("change", () => {
  currentPaperId = paperSelect.value;

  if (navPaperSelect) {
    navPaperSelect.value = currentPaperId;
  }

  questionInput.value = "q1";
  loadQuestion("q1");
});


document.querySelectorAll("[data-question]").forEach((button) => {
  button.addEventListener("click", () => {
    const questionId = button.getAttribute("data-question");
    questionInput.value = questionId;
    loadQuestion(questionId);
  });
});


if (navPaperSelect) {
  navPaperSelect.addEventListener("change", () => {
    currentPaperId = navPaperSelect.value;
    paperSelect.value = currentPaperId;

    questionInput.value = "q1";
    loadQuestion("q1");

    const reportSection = document.querySelector(".main-grid");
    if (reportSection) {
      reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}


if (openSelectedPaperButton) {
  openSelectedPaperButton.addEventListener("click", () => {
    currentPaperId = navPaperSelect.value;
    paperSelect.value = currentPaperId;

    questionInput.value = "q1";
    loadQuestion("q1");

    const reportSection = document.querySelector(".main-grid");
    if (reportSection) {
      reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}


analyzeImageButton.addEventListener("click", () => {
  runDemoPipeline();
});


imageUpload.addEventListener("change", async () => {
  const file = imageUpload.files[0];

  if (!file) {
    imagePreview.style.display = "none";
    return;
  }

  const imageUrl = URL.createObjectURL(file);
  imagePreview.src = imageUrl;
  imagePreview.style.display = "block";

  await runOcrFromImage(file);
});


loadPapers().then(() => {
  loadQuestion("q2");
});

function renderLearningMap(items) {
  learningMapEl.innerHTML = "";

  if (!items || items.length === 0) {
    learningMapEl.textContent = "No learning map available.";
    return;
  }

  items.forEach((item, index) => {
    const node = document.createElement("span");
    node.className = "path-node";
    node.textContent = item;
    learningMapEl.appendChild(node);

    if (index < items.length - 1) {
      const arrow = document.createElement("span");
      arrow.className = "path-arrow";
      arrow.textContent = "→";
      learningMapEl.appendChild(arrow);
    }
  });
}


function renderSimilarQuestions(items) {
  similarQuestionsEl.innerHTML = "";

  if (!items || items.length === 0) {
    similarQuestionsEl.textContent = "No similar exam patterns found in the current MVP dataset.";
    return;
  }

  items.forEach((item) => {
    const details = document.createElement("details");
    details.className = "similar-details";

    const summary = document.createElement("summary");
    summary.innerHTML = `
      <span class="similar-title">${item.question_id} | ${item.exam_pattern}</span>
      <span class="similar-meta">${item.reason} | Official answer: ${item.official_answer}</span>
    `;

    const body = document.createElement("div");
    body.className = "similar-body";

    const question = document.createElement("p");
    const similarQuestionNumber = item.question_number
      || (String(item.question_id || "").match(/_Q(\d{1,2})$/i)?.[1]);

    question.innerHTML = `<strong>Question Preview:</strong> ${
      removeLeadingQuestionNumber(item.question_text, similarQuestionNumber) || "No preview available."
    }`;
    
    const goal = document.createElement("p");
    goal.innerHTML = `<strong>Question Goal:</strong> ${item.question_goal || "Not available."}`;

    const decisive = document.createElement("p");
    decisive.innerHTML = `<strong>Decisive Point:</strong> ${item.decisive_point || "Not available."}`;

    const traps = document.createElement("p");
    traps.innerHTML = `<strong>Common Traps:</strong> ${item.common_traps || "Not available."}`;

    const difficulty = document.createElement("p");
    difficulty.innerHTML = `<strong>Difficulty:</strong> ${item.difficulty_score || "-"} / ${item.difficulty_label || "unrated"}`;

    const explanation = document.createElement("p");
    explanation.innerHTML = `<strong>Brief Explanation:</strong> ${item.teacher_explanation || "Not available."}`;

    const button = document.createElement("button");
    button.className = "open-report-button";
    button.textContent = "Open Full Report";
    button.addEventListener("click", () => {
      questionInput.value = item.question_id;
      loadQuestion(item.question_id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    body.appendChild(question);
    body.appendChild(goal);
    body.appendChild(decisive);
    body.appendChild(traps);
    body.appendChild(difficulty);
    body.appendChild(explanation);
    body.appendChild(button);

    details.appendChild(summary);
    details.appendChild(body);
    similarQuestionsEl.appendChild(details);
  });
}

function renderSourceTrace(items) {
  sourceTraceEl.innerHTML = "";

  if (!items || items.length === 0) {
    sourceTraceEl.textContent = "No source trace available.";
    return;
  }

  items.forEach((item) => {
    const block = document.createElement("div");
    block.className = "source-item";

    const title = document.createElement("strong");
    title.textContent = `${item.source_type} · ${item.status}`;

    const usage = document.createElement("p");
    usage.textContent = item.usage;

    block.appendChild(title);
    block.appendChild(usage);
    sourceTraceEl.appendChild(block);
  });
}
