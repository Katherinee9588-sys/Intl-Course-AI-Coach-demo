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

function isStructuredPaperValue(value) {
  return String(value || "").startsWith("structured::");
}

function getStructuredPaperId(value) {
  return String(value || "").replace("structured::", "");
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

function renderTeacherExplanation(report) {
  if (!teacherExplanationEl) {
    return;
  }

  teacherExplanationEl.innerHTML = "";

  const explanation = report.teacher_explanation;
  const strategy = report.teacher_strategy || {};

  const addBlock = (title, content) => {
    if (!content) {
      return;
    }

    const block = document.createElement("div");
    block.className = "teacher-block";

    const heading = document.createElement("strong");
    heading.textContent = title;

    const paragraph = document.createElement("p");

    if (typeof content === "object") {
      paragraph.textContent = cleanDisplayText(JSON.stringify(content, null, 2));
    } else {
      paragraph.textContent = cleanDisplayText(content);
    }

    block.appendChild(heading);
    block.appendChild(paragraph);
    teacherExplanationEl.appendChild(block);
  };

  if (typeof explanation === "object" && explanation !== null) {
    addBlock("题目意图", explanation.question_intent);
    addBlock("老师讲解", explanation.detailed_explanation);
    addBlock("核心逻辑", explanation.core_logic);
    addBlock("CAIE 偏好", explanation.caie_preference);
    addBlock("常见陷阱", explanation.common_trap);
  } else {
    addBlock("老师讲解", explanation);
  }

  addBlock("Exam Shortcut", strategy.exam_shortcut);
  addBlock("Marking Logic", strategy.mark_scheme_preference);
  addBlock("Student Trap", strategy.student_trap);
  addBlock("Score Strategy", strategy.score_strategy);
  addBlock("Confidence Builder", strategy.confidence_builder);

  if (!teacherExplanationEl.innerHTML.trim()) {
    teacherExplanationEl.innerHTML = "<p>暂无 teacher explanation。</p>";
  }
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

  questionTitleEl.textContent = questionNumber
    ? `${cleanTitlePaper} · Q${questionNumber}`
    : (report.question_id || "Question");

  officialAnswerEl.textContent = report.official_answer || "-";

  questionTextEl.textContent = removeLeadingQuestionNumber(
    report.question_text || "",
    questionNumber
  );

  renderOptions(report.options || {});
  renderKnowledgePoints(report.knowledge_points || []);
  renderLearningMap(report.learning_map || []);
  renderCurriculumAlignment(report);

  questionGoalEl.textContent = cleanDisplayText(report.question_goal);

  // 保留你现在的 teacher strategy 合并逻辑
  renderTeacherExplanation(report);

  decisivePointEl.textContent = cleanDisplayText(report.decisive_point);
  commonTrapsEl.textContent = cleanDisplayText(report.common_traps);
  examinerIntentEl.textContent = cleanDisplayText(report.examiner_intent);
  examStrategyEl.textContent = cleanDisplayText(report.exam_strategy);

  renderSimilarQuestions(report.similar_questions || []);
  renderSourceTrace(report.source_trace || []);

  const visualText = String(report.visual_dependency || report.visual_note || "").toLowerCase();

  if (report.has_visual === true && report.visual_note) {
    visualNoticeEl.textContent = cleanDisplayText(report.visual_note);
    visualNoticeEl.style.display = "block";
  } else {
    visualNoticeEl.textContent = "";
    visualNoticeEl.style.display = "none";
  }
}

async function loadStructuredPaper(paperId, mainQuestion = "Q1") {
  const response = await fetch(`${API_BASE}/structured-paper/${paperId}`);
  const paper = await response.json();

  renderStructuredPaper(paper, mainQuestion);
}


function renderStructuredPaper(paper, activeMainQuestion = "Q1") {
  const normalizedMain = String(activeMainQuestion || "Q1").toUpperCase().replace(/\s+/g, "");

  const selectedMain =
    (paper.main_questions || []).find((q) => q.main_question.toUpperCase() === normalizedMain) ||
    (paper.main_questions || [])[0];

  renderAgentSteps([
    "Structured Paper 2 loaded from structured bank",
    "Main question selected",
    "Subparts grouped under the same big question",
    "Mark atoms retrieved from mark scheme",
    "Teacher strategy and student traps displayed per subpart",
    "Score path generated for structured-question answering"
  ]);

  questionTitleEl.textContent = `${paper.paper_label} · ${selectedMain?.main_question || "Q1"}`;
  officialAnswerEl.textContent = `${selectedMain?.total_marks || "-"} marks`;

  const reportGrid = document.querySelector(".grid");
  reportGrid.innerHTML = "";

  const mainButtonsHtml = (paper.main_questions || [])
    .map((q) => `
      <button
        class="structured-main-button ${q.main_question === selectedMain.main_question ? "active" : ""}"
        data-main-question="${q.main_question}"
      >
        ${q.main_question}
        <span>${q.subpart_count} subparts · ${q.total_marks} marks</span>
      </button>
    `)
    .join("");

  const subpartsHtml = (selectedMain.subparts || [])
    .map((sp) => {
      const tagsHtml = (sp.retrieval_tags || [])
        .map((tag) => `<span class="tag">${cleanDisplayText(tag)}</span>`)
        .join("");

      const markAtomsHtml = (sp.mark_atoms || [])
        .map((atom, index) => `
          <div class="mark-atom-item">
            <strong>Mark ${index + 1}</strong>
            <p>${cleanDisplayText(atom)}</p>
          </div>
        `)
        .join("");

      const strategy = sp.teacher_strategy || {};

      return `
        <article class="structured-subpart-card">
          <div class="structured-subpart-header">
            <div>
              <p class="eyebrow">Subpart</p>
              <h3>${cleanDisplayText(sp.label)}</h3>
            </div>
            <div class="subpart-mark-badge">${sp.marks || "-"} marks</div>
          </div>

          <h4>题目任务 / Task</h4>
          <p>${cleanDisplayText(sp.task) || "暂未标注完整题干。"}</p>

          ${
            tagsHtml
              ? `
                <h4>Retrieval Tags</h4>
                <div>${tagsHtml}</div>
              `
              : ""
          }

          <h4>Official Mark Atoms / 官方得分点</h4>
          <div class="mark-atoms-box">
            ${markAtomsHtml || "<p>暂无 mark atoms。</p>"}
          </div>

          <div class="mini-grid">
            <div>
              <h4>决定性点</h4>
              <p>${cleanDisplayText(sp.decisive_point || strategy.exam_shortcut) || "暂未标注"}</p>
            </div>
            <div>
              <h4>常见陷阱</h4>
              <p>${cleanDisplayText(sp.common_traps || strategy.student_trap) || "暂未标注"}</p>
            </div>
          </div>

          <h4>Score Path / 得分路径</h4>
          <p>${cleanDisplayText(sp.score_path || strategy.score_strategy) || "暂未标注"}</p>

          <details class="similar-details">
            <summary>展开 teacher strategy</summary>
            <div class="similar-body">
              <p><strong>Exam Shortcut：</strong>${cleanDisplayText(strategy.exam_shortcut) || "暂未标注"}</p>
              <p><strong>Marking Logic：</strong>${cleanDisplayText(strategy.mark_scheme_preference) || "暂未标注"}</p>
              <p><strong>Student Trap：</strong>${cleanDisplayText(strategy.student_trap) || "暂未标注"}</p>
              <p><strong>Confidence Builder：</strong>${cleanDisplayText(strategy.confidence_builder) || "暂未标注"}</p>
            </div>
          </details>
        </article>
      `;
    })
    .join("");

  reportGrid.innerHTML = `
    <section class="card wide industrial-section">
      <p class="eyebrow">Structured Paper 2</p>
      <h3>${paper.paper_label}</h3>

      <div class="mini-grid">
        <div>
          <strong>Paper Type</strong>
          <p>Structured Questions</p>
        </div>
        <div>
          <strong>Current Big Question</strong>
          <p class="answer-inline">${selectedMain.main_question} · ${selectedMain.total_marks} marks</p>
        </div>
      </div>

      <h4>选择大题</h4>
      <div class="structured-main-switcher">
        ${mainButtonsHtml}
      </div>
    </section>

    <section class="card wide industrial-section">
      <p class="eyebrow">Grouped Subpart Analysis</p>
      <h3>${selectedMain.main_question} 逐小问得分分析</h3>
      <p>
        Paper 2 大题不按 A/B/C/D 选择题逻辑展示，而是按一个大题下的多个 subparts，
        逐个拆出 task、mark atoms、student trap 和 score path。
      </p>

      <div class="structured-subpart-list">
        ${subpartsHtml}
      </div>
    </section>
  `;

  document.querySelectorAll("[data-main-question]").forEach((button) => {
    button.addEventListener("click", () => {
      const mainQuestion = button.getAttribute("data-main-question");
      questionInput.value = mainQuestion;
      renderStructuredPaper(paper, mainQuestion);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

function setPipelineStatus(steps) {
  if (!pipelineStatus) {
    return;
  }

  pipelineStatus.innerHTML = "";

  (steps || []).forEach((step) => {
    const item = document.createElement("div");
    item.className = step.done ? "pipeline-step done" : "pipeline-step";

    const icon = document.createElement("span");
    icon.textContent = step.done ? "✓" : "•";

    const label = document.createElement("p");
    label.textContent = step.label || String(step);

    item.appendChild(icon);
    item.appendChild(label);
    pipelineStatus.appendChild(item);
  });
}

async function runDemoPipeline() {
  const query = (ocrQueryInput.value || "").trim();

  if (!query) {
    setPipelineStatus([
      {
        label: "等待输入",
        detail: "请先上传题目图片，或在 OCR/Text Query 中输入题干关键词。",
        status: "running"
      }
    ]);
    return;
  }

  const baseSteps = [
    {
      label: "接收题目输入",
      detail: "系统已读取图片 OCR / 手动输入文本。",
      status: "running"
    },
    {
      label: "构建检索查询",
      detail: "提取关键词、化学术语、数字条件与题型信号。",
      status: "pending"
    },
    {
      label: "匹配结构化题库",
      detail: "在 official paper + mark scheme + teacher layer 中查找最相似题目。",
      status: "pending"
    },
    {
      label: "锁定最佳候选题",
      detail: "根据 topic overlap、question intent 与 retrieval tags 排序。",
      status: "pending"
    },
    {
      label: "生成 Exam Intelligence Report",
      detail: "输出题目理解、标准解析、考试策略与相似题提示。",
      status: "pending"
    }
  ];

  setPipelineStatus(baseSteps);
  await wait(260);

  baseSteps[0].status = "done";
  baseSteps[1].status = "running";
  setPipelineStatus(baseSteps);
  await wait(260);

  const normalizedQuery = query
    .replace(/\s+/g, " ")
    .replace(/[|]/g, " ")
    .trim();

  baseSteps[1].status = "done";
  baseSteps[1].detail = `Query: ${normalizedQuery}`;
  baseSteps[2].status = "running";
  setPipelineStatus(baseSteps);
  await wait(260);

  const response = await fetch(`${API_BASE}/search?q=${encodeURIComponent(normalizedQuery)}`);

  if (!response.ok) {
    throw new Error(`Search API failed: ${response.status}`);
  }

  const data = await response.json();
  const results = data.results || [];

  renderSearchResults(results);

  baseSteps[2].status = "done";
  baseSteps[2].detail = `已检索到 ${results.length} 个候选题。`;

  if (!results.length) {
    baseSteps[3].status = "running";
    baseSteps[3].detail = "暂未找到高置信匹配，请尝试输入更具体的题干关键词。";
    setPipelineStatus(baseSteps);
    return;
  }

  const best = results[0];

  baseSteps[3].status = "running";
  baseSteps[3].detail = `Best Match: ${best.question_id} · score ${best.match_score ?? "-"}`;
  setPipelineStatus(baseSteps);
  await wait(300);

  baseSteps[3].status = "done";
  baseSteps[4].status = "running";
  setPipelineStatus(baseSteps);
  await wait(250);

  questionInput.value = best.question_id;
  await loadQuestion(best.question_id);

  baseSteps[4].status = "done";
  baseSteps[4].detail = `已生成 ${best.paper_label || ""} Q${best.question_number || ""} 的考试智能报告。`;
  setPipelineStatus(baseSteps);
}


function renderSearchResults(results) {
  if (!searchResults) {
    return;
  }

  searchResults.innerHTML = "";

  if (!results || !results.length) {
    searchResults.innerHTML = `
      <div class="search-result-card">
        <strong>暂无高置信匹配</strong>
        <p>请尝试输入更完整的题干关键词，例如 reagent、compound name、calculation condition。</p>
      </div>
    `;
    return;
  }

  results.slice(0, 4).forEach((item, index) => {
    const card = document.createElement("button");
    card.className = index === 0 ? "search-result-card best" : "search-result-card";

    card.innerHTML = `
      <span>${index === 0 ? "Best Match" : "Candidate " + (index + 1)}</span>
      <strong>${item.paper_label || ""} · Q${item.question_number || ""}</strong>
      <p>${item.preview || item.question_goal || ""}</p>
      <small>match score: ${item.match_score ?? "-"}</small>
    `;

    card.addEventListener("click", async () => {
      questionInput.value = item.question_id;
      await loadQuestion(item.question_id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    searchResults.appendChild(card);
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
  const selectedPaperValue = paperSelect.value;

  if (isStructuredPaperValue(selectedPaperValue)) {
    const paperId = getStructuredPaperId(selectedPaperValue);
    loadStructuredPaper(paperId, questionInput.value || "Q1");
    return;
  }

  loadQuestion(questionInput.value);
});


paperSelect.addEventListener("change", () => {
  const selectedPaperValue = paperSelect.value;

  if (navPaperSelect) {
    navPaperSelect.value = selectedPaperValue;
  }

  if (isStructuredPaperValue(selectedPaperValue)) {
    currentPaperId = selectedPaperValue;
    questionInput.value = "Q1";
    loadStructuredPaper(getStructuredPaperId(selectedPaperValue), "Q1");
    return;
  }

  currentPaperId = selectedPaperValue;
  questionInput.value = "q1";
  loadQuestion("q1");
});


document.querySelectorAll("[data-question]").forEach((button) => {
  button.addEventListener("click", () => {
    const questionId = button.getAttribute("data-question");
    const selectedPaperValue = paperSelect.value;

    if (isStructuredPaperValue(selectedPaperValue)) {
      const mainQuestion = questionId.toUpperCase();
      questionInput.value = mainQuestion;
      loadStructuredPaper(getStructuredPaperId(selectedPaperValue), mainQuestion);
      return;
    }

    questionInput.value = questionId;
    loadQuestion(questionId);
  });
});


if (navPaperSelect) {
  navPaperSelect.addEventListener("change", () => {
    const selectedPaperValue = navPaperSelect.value;

    paperSelect.value = selectedPaperValue;

    if (isStructuredPaperValue(selectedPaperValue)) {
      currentPaperId = selectedPaperValue;
      questionInput.value = "Q1";
      loadStructuredPaper(getStructuredPaperId(selectedPaperValue), "Q1");
      return;
    }

    currentPaperId = selectedPaperValue;
    questionInput.value = "q1";
    loadQuestion("q1");
  });
}


if (openSelectedPaperButton) {
  openSelectedPaperButton.addEventListener("click", () => {
    const selectedPaperValue = navPaperSelect.value;

    paperSelect.value = selectedPaperValue;

    if (isStructuredPaperValue(selectedPaperValue)) {
      currentPaperId = selectedPaperValue;
      questionInput.value = "Q1";
      loadStructuredPaper(getStructuredPaperId(selectedPaperValue), "Q1");
    } else {
      currentPaperId = selectedPaperValue;
      questionInput.value = "q1";
      loadQuestion("q1");
    }

    const reportSection = document.querySelector(".layout");
    if (reportSection) {
      reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}


imageUpload.addEventListener("change", async () => {
  const file = imageUpload.files[0];

  if (!file) {
    imagePreview.style.display = "none";
    return;
  }

  const imageUrl = URL.createObjectURL(file);
  imagePreview.src = imageUrl;
  imagePreview.style.display = "block";

  const selectedPaperValue = paperSelect.value;

  if (isStructuredPaperValue(selectedPaperValue)) {
    setPipelineStatus([
      { label: "Image preview generated", done: true },
      { label: "Structured Paper 2 image search is planned", done: false },
      { label: "Current MVP supports grouped Q1-Q4 browsing for Paper 2", done: false }
    ]);
    return;
  }

  await runOcrFromImage(file);
});


async function appendStructuredPaperOptions() {
  try {
    const response = await fetch(`${API_BASE}/structured-papers`);
    const data = await response.json();

    (data.papers || []).forEach((paper) => {
      const value = `structured::${paper.paper_id}`;
      const label = `${paper.paper_label} | ${paper.main_question_count} main questions`;

      const option1 = document.createElement("option");
      option1.value = value;
      option1.textContent = label;
      paperSelect.appendChild(option1);

      if (navPaperSelect) {
        const option2 = document.createElement("option");
        option2.value = value;
        option2.textContent = label;
        navPaperSelect.appendChild(option2);
      }
    });
  } catch (error) {
    console.warn("Structured paper options not loaded:", error);
  }
}

loadPapers().then(async () => {
  await appendStructuredPaperOptions();
  loadQuestion("q2");
});

// ==============================
// Hard bind OCR / Text Search
// ==============================

function bindSearchControls() {
  console.log("Binding OCR/Text search controls");

  if (!analyzeImageButton) {
    console.error("analyzeImageButton not found");
    return;
  }

  analyzeImageButton.onclick = async () => {
    console.log("Search button clicked");

    const originalText = analyzeImageButton.textContent;
    analyzeImageButton.textContent = "Analyzing...";
    analyzeImageButton.disabled = true;

    const selectedPaperValue = paperSelect.value;

    try {
      if (isStructuredPaperValue(selectedPaperValue)) {
        setPipelineStatus([
          { label: "Structured Paper 2 selected", done: true },
          { label: "Paper 2 uses grouped Q1-Q4 subpart browsing in current MVP", done: true },
         { label: "Photo search for structured papers is reserved for the next pipeline", done: false }
        ]);
        return;
      }

      await runDemoPipeline();
    } catch (error) {
      console.error("runDemoPipeline failed:", error);
      setPipelineStatus([
        { label: "OCR/Text query received", done: true },
        { label: "Search pipeline failed", done: false },
        { label: String(error.message || error), done: false }
      ]);
    } finally {
      analyzeImageButton.textContent = originalText || "Search from OCR/Text";
      analyzeImageButton.disabled = false;
    }
  };

  if (!imageUpload) {
    console.error("imageUpload not found");
    return;
  }

  imageUpload.onchange = async () => {
    console.log("Image upload changed");

    const file = imageUpload.files && imageUpload.files[0];

    if (!file) {
      imagePreview.style.display = "none";
      return;
    }

    const imageUrl = URL.createObjectURL(file);
    imagePreview.src = imageUrl;
    imagePreview.style.display = "block";

    const selectedPaperValue = paperSelect.value;

    if (isStructuredPaperValue(selectedPaperValue)) {
      setPipelineStatus([
        { label: "Image preview generated", done: true },
        { label: "Structured Paper 2 image search is planned", done: false },
        { label: "Current MVP supports grouped Q1-Q4 browsing for Paper 2", done: true }
      ]);
      return;
    }

    try {
      if (typeof runOcrFromImage === "function") {
        await runOcrFromImage(file);
      } else {
        setPipelineStatus([
          { label: "Image preview generated", done: true },
          { label: "OCR function not found", done: false },
          { label: "Please type keywords into OCR/Text Query manually", done: false }
        ]);
      }
    } catch (error) {
      console.error("OCR failed:", error);
      setPipelineStatus([
        { label: "Image preview generated", done: true },
        { label: "OCR failed", done: false },
        { label: String(error.message || error), done: false }
      ]);
    }
  };
}

bindSearchControls();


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

function renderCurriculumAlignment(report) {
  if (!curriculumAlignmentEl) {
    return;
  }

  curriculumAlignmentEl.innerHTML = "";

  const items = [
    {
      title: "Coursebook References",
      value: report.coursebook_refs
    },
    {
      title: "Syllabus References",
      value: report.syllabus_refs
    },
    {
      title: "Definition References",
      value: report.definition_refs
    },
    {
      title: "Difficulty Profile",
      value: report.difficulty_score
        ? `Overall: ${report.difficulty_score} / ${report.difficulty_label || "medium"}`
        : ""
    },
    {
      title: "Difficulty Reason",
      value: report.difficulty_reason
    }
  ];

  items.forEach((item) => {
    if (!item.value) {
      return;
    }

    const block = document.createElement("div");
    block.className = "curriculum-item";

    const title = document.createElement("strong");
    title.textContent = item.title;

    const content = document.createElement("p");
    content.textContent = cleanDisplayText(item.value);

    block.appendChild(title);
    block.appendChild(content);
    curriculumAlignmentEl.appendChild(block);
  });

  if (!curriculumAlignmentEl.innerHTML.trim()) {
    curriculumAlignmentEl.innerHTML = "<p>暂无 curriculum alignment。</p>";
  }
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

console.log("APP JS LOADED - 0701 SEARCH FIX");

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function setPipelineStatus(steps) {
  if (!pipelineStatus) {
    return;
  }

  pipelineStatus.innerHTML = "";

  (steps || []).forEach((step, index) => {
    const status = step.status || (step.done ? "done" : "pending");

    const item = document.createElement("div");
    item.className = `pipeline-step ${status}`;

    const icon = document.createElement("span");
    icon.className = "pipeline-icon";

    if (status === "done") {
      icon.textContent = "✓";
    } else if (status === "running") {
      icon.textContent = "●";
    } else {
      icon.textContent = index + 1;
    }

    const content = document.createElement("div");
    content.className = "pipeline-content";

    const label = document.createElement("strong");
    label.textContent = step.label || String(step);

    content.appendChild(label);

    if (step.detail) {
      const detail = document.createElement("p");
      detail.textContent = step.detail;
      content.appendChild(detail);
    }

    item.appendChild(icon);
    item.appendChild(content);
    pipelineStatus.appendChild(item);
  });
}