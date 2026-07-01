import json
import re
from pathlib import Path
from typing import Any, Dict, List

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_PATH = BASE_DIR / "data" / "processed" / "question_bank.json"

app = FastAPI(
    title="Intl-Course-AI-Coach API",
    description="Backend API for the Exam Intelligence Agent MVP.",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STRATEGY_OVERRIDES_PATH = BASE_DIR / "data" / "manual" / "teacher_strategy_overrides.json"
STRATEGY_RULES_PATH = BASE_DIR / "data" / "strategy_rules" / "as_chem_strategy_training_additions_v1.json"

def load_teacher_strategy_overrides() -> Dict[str, Any]:
    if not STRATEGY_OVERRIDES_PATH.exists():
        return {}

    with open(STRATEGY_OVERRIDES_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

def load_dataset() -> Dict[str, Any]:
    if not DATASET_PATH.exists():
        raise FileNotFoundError(
            f"Dataset not found at {DATASET_PATH}. "
            "Please run scripts/build_dataset.py and scripts/add_teacher_notes.py first."
        )

    with open(DATASET_PATH, "r", encoding="utf-8") as file:
        return json.load(file)

def load_strategy_rules() -> Dict[str, Any]:
    if not STRATEGY_RULES_PATH.exists():
        return {}

    with open(STRATEGY_RULES_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def flatten_strategy_rules() -> List[Dict[str, Any]]:
    data = load_strategy_rules()
    modules = data.get("modules", {})
    flattened_rules = []

    for module_name, module in modules.items():
        for rule in module.get("rules", []):
            rule_id = (
                rule.get("rule_id")
                or rule.get("test")
                or rule.get("trend")
                or f"{module_name}_{len(flattened_rules) + 1}"
            )

            trigger_text = " ".join([
                str(rule.get("trigger", "")),
                str(rule.get("test", "")),
                str(rule.get("positive_for", "")),
                str(rule.get("trend", "")),
                str(rule.get("observation", "")),
                str(rule.get("strategy", "")),
                str(rule.get("teacher_strategy", "")),
                str(rule.get("teacher_note", "")),
            ]).lower()

            flattened_rules.append({
                "module": module_name,
                "rule_id": rule_id,
                "trigger_text": trigger_text,
                "raw_rule": rule,
            })

    return flattened_rules


def score_strategy_rule_match(question: Dict[str, Any], rule: Dict[str, Any]) -> int:
    question_text = " ".join([
        str(question.get("raw_text", "")),
        str(question.get("question_text", "")),
        str(question.get("stem", "")),
        str(question.get("question_goal", "")),
        str(question.get("teacher_explanation", "")),
        " ".join(question.get("knowledge_points", []) or []),
        " ".join(question.get("topic_tags", []) or []),
    ]).lower()

    trigger_text = rule.get("trigger_text", "")
    score = 0

    keywords = [
        "alkene", "c=c", "bromine", "br2", "halogenoalkane", "naoh",
        "ethanol", "aqueous", "elimination", "substitution",
        "carbonyl", "aldehyde", "ketone", "2,4-dnph", "fehling",
        "tollens", "iodoform", "carboxylic", "ester",
        "group 17", "halogen", "halide", "oxidising", "reducing",
        "agno3", "agcl", "agbr", "agi", "chlorine", "bromine", "iodine",
        "m.p.", "b.p.", "boiling", "melting", "density"
    ]

    for keyword in keywords:
        if keyword in question_text and keyword in trigger_text:
            score += 3

    for token in trigger_text.replace("/", " ").replace("+", " ").replace("-", " ").split():
        token = token.strip().lower()

        if len(token) < 4:
            continue

        if token in question_text:
            score += 1

    return score


def find_strategy_rule_hits(question: Dict[str, Any], limit: int = 4) -> List[Dict[str, Any]]:
    candidates = []

    for rule in flatten_strategy_rules():
        score = score_strategy_rule_match(question, rule)

        if score <= 0:
            continue

        raw_rule = rule.get("raw_rule", {})

        candidates.append({
            "module": rule.get("module"),
            "rule_id": rule.get("rule_id"),
            "match_score": score,
            "trigger": raw_rule.get("trigger") or raw_rule.get("test") or raw_rule.get("trend"),
            "strategy": raw_rule.get("strategy") or raw_rule.get("teacher_strategy") or raw_rule.get("teacher_note"),
            "teacher_note": raw_rule.get("teacher_note") or raw_rule.get("teacher_strategy"),
            "exam_preference": raw_rule.get("exam_preference"),
            "observation": raw_rule.get("observation"),
        })

    candidates.sort(key=lambda item: item["match_score"], reverse=True)
    return candidates[:limit]

def get_questions() -> List[Dict[str, Any]]:
    dataset = load_dataset()
    return dataset.get("questions", [])


def get_default_paper_id() -> str:
    dataset = load_dataset()

    metadata = dataset.get("metadata", {})
    default_paper_id = metadata.get("default_paper_id")

    if default_paper_id:
        return default_paper_id

    papers = dataset.get("papers", [])

    if papers:
        return papers[0].get("paper_id")

    questions = get_questions()

    if not questions:
        return ""

    latest = sorted(
        questions,
        key=lambda item: (item.get("year") or 0, item.get("paper_id") or ""),
        reverse=True
    )[0]

    return latest.get("paper_id", "")


def find_question(question_id: str) -> Dict[str, Any]:
    normalized_id = question_id.lower().strip()
    questions = get_questions()

    for question in questions:
        if str(question.get("question_id", "")).lower() == normalized_id:
            return question

    short_match = re.fullmatch(r"q(\d{1,2})", normalized_id)

    if short_match:
        question_number = int(short_match.group(1))
        default_paper_id = get_default_paper_id()

        for question in questions:
            if (
                question.get("paper_id") == default_paper_id
                and question.get("question_number") == question_number
            ):
                return question

        for question in questions:
            if question.get("question_number") == question_number:
                return question

    raise HTTPException(status_code=404, detail=f"Question not found: {question_id}")


def normalize_text(value: Any) -> str:
    if value is None:
        return ""

    if isinstance(value, list):
        return " ".join(str(item) for item in value).lower()

    return str(value).lower()


def infer_learning_map(question: Dict[str, Any]) -> List[str]:
    knowledge_text = normalize_text(question.get("knowledge_points", []))
    goal_text = normalize_text(question.get("question_goal", ""))
    combined = f"{knowledge_text} {goal_text}"

    if "limiting reagent" in combined or "stoichiometry" in combined or "mole" in combined:
        return [
            "AS Chemistry",
            "Physical Chemistry",
            "Amount of Substance",
            "Stoichiometry",
            "Limiting Reagent"
        ]

    if "boltzmann" in combined or "activation energy" in combined:
        return [
            "AS Chemistry",
            "Physical Chemistry",
            "Reaction Kinetics",
            "Boltzmann Distribution",
            "Activation Energy"
        ]

    if "ionisation" in combined or "periodic" in combined or "group 17" in combined:
        return [
            "AS Chemistry",
            "Inorganic Chemistry",
            "Periodicity",
            "Ionisation Energy",
            "Group Trends"
        ]

    if "equilibrium" in combined or "le chatelier" in combined:
        return [
            "AS Chemistry",
            "Physical Chemistry",
            "Equilibria",
            "Le Chatelier Principle",
            "Yield Optimisation"
        ]

    if "enthalpy" in combined or "hess" in combined or "combustion" in combined:
        return [
            "AS Chemistry",
            "Physical Chemistry",
            "Energetics",
            "Enthalpy Change",
            "Hess Cycles"
        ]

    if "bonding" in combined or "structure" in combined or "bond angle" in combined:
        return [
            "AS Chemistry",
            "Physical Chemistry",
            "Chemical Bonding",
            "Structure and Bonding",
            "Shape and Bond Angle"
        ]

    if "organic" in combined or "ester" in combined or "alcohol" in combined:
        return [
            "AS Chemistry",
            "Organic Chemistry",
            "Functional Groups",
            "Reaction Pathways",
            "Exam Application"
        ]

    return [
        "AS Chemistry",
        "Exam Practice",
        "Topic Classification Pending"
    ]


def infer_exam_pattern(question: Dict[str, Any]) -> str:
    knowledge_text = normalize_text(question.get("knowledge_points", []))
    goal_text = normalize_text(question.get("question_goal", ""))
    combined = f"{knowledge_text} {goal_text}"

    if "limiting reagent" in combined:
        return "limiting reagent calculation"
    if "stoichiometry" in combined:
        return "stoichiometry calculation"
    if "boltzmann" in combined:
        return "Boltzmann distribution interpretation"
    if "ionisation" in combined:
        return "successive ionisation energy pattern recognition"
    if "equilibrium" in combined or "le chatelier" in combined:
        return "equilibrium shift prediction"
    if "enthalpy" in combined or "hess" in combined:
        return "enthalpy calculation"
    if "bond angle" in combined:
        return "molecular shape and bond angle comparison"
    if "oxidation" in combined:
        return "oxidation number and redox classification"

    return "exam reasoning pattern"


def infer_exam_strategy(question: Dict[str, Any]) -> str:
    pattern = infer_exam_pattern(question)

    strategies = {
        "limiting reagent calculation": (
            "For limiting reagent questions, first write or infer the balanced equation, "
            "convert the given quantities into moles, identify the limiting reagent, apply the mole ratio, "
            "then convert back to the required unit. The key is not to calculate the product first, "
            "but to decide which reagent controls the amount reacted."
        ),
        "stoichiometry calculation": (
            "For stoichiometry questions, always convert all given quantities into moles first, "
            "then use the balanced equation ratio. Most wrong answers come from using mass or volume directly "
            "without converting through molar relationships."
        ),
        "Boltzmann distribution interpretation": (
            "For Boltzmann distribution questions, identify exactly what the graph is asking for: "
            "same energy, same activation energy, changed temperature, or changed catalyst. "
            "When temperature decreases, fewer particles have high energy, so the high-energy tail decreases."
        ),
        "successive ionisation energy pattern recognition": (
            "For successive ionisation energy questions, locate the large jump. "
            "The jump shows when removal enters an inner shell, so the number of electrons removed before the jump "
            "equals the number of outer-shell electrons."
        ),
        "equilibrium shift prediction": (
            "For equilibrium questions, compare gas moles, temperature effect, catalyst effect, and concentration changes separately. "
            "Catalysts change rate, not equilibrium yield. Pressure favours the side with fewer gas molecules."
        ),
        "enthalpy calculation": (
            "For enthalpy questions, first identify whether the data are combustion, formation, or experimental q=mcΔT data. "
            "Then choose the correct Hess cycle direction and keep units consistent between J and kJ."
        ),
        "molecular shape and bond angle comparison": (
            "For bond angle questions, identify electron pair geometry first, then adjust for lone pair repulsion. "
            "Lone pairs compress bond angles; sp2 trigonal planar regions are usually around 120 degrees."
        ),
        "oxidation number and redox classification": (
            "For redox questions, calculate oxidation numbers before naming the reaction type. "
            "Disproportionation requires the same element to be both oxidised and reduced in the same reaction."
        )
    }

    return strategies.get(
        pattern,
        "For this type of exam question, identify the tested concept, locate the decisive condition in the question stem, "
        "eliminate distractors using mark-scheme logic, and connect the answer to the relevant syllabus skill."
    )


def calculate_similarity_score(current: Dict[str, Any], candidate: Dict[str, Any]) -> float:
    if current.get("question_id") == candidate.get("question_id"):
        return 0.0

    current_tags = set(tag.lower() for tag in current.get("knowledge_points", []))
    candidate_tags = set(tag.lower() for tag in candidate.get("knowledge_points", []))

    overlap = current_tags.intersection(candidate_tags)
    score = float(len(overlap)) * 2.0

    current_map = infer_learning_map(current)
    candidate_map = infer_learning_map(candidate)

    if len(current_map) >= 3 and len(candidate_map) >= 3:
        if current_map[:3] == candidate_map[:3]:
            score += 1.5
        elif current_map[:2] == candidate_map[:2]:
            score += 0.8

    current_pattern = infer_exam_pattern(current)
    candidate_pattern = infer_exam_pattern(candidate)

    if current_pattern == candidate_pattern and current_pattern != "exam reasoning pattern":
        score += 2.0

    return score


def get_similar_questions(question: Dict[str, Any], limit: int = 5) -> List[Dict[str, Any]]:
    candidates = []

    for candidate in get_questions():
        score = calculate_similarity_score(question, candidate)

        if score < 2.0:
            continue

        shared_tags = sorted(
            set(tag.lower() for tag in question.get("knowledge_points", []))
            .intersection(set(tag.lower() for tag in candidate.get("knowledge_points", [])))
        )

        candidates.append({
            "question_id": candidate.get("question_id"),
            "question_number": candidate.get("question_number"),
            "paper_label": candidate.get("paper_label"),
            "official_answer": candidate.get("official_answer"),
            "knowledge_points": candidate.get("knowledge_points", []),
            "exam_pattern": infer_exam_pattern(candidate),
            "similarity_score": score,
            "reason": (
                f"Shared knowledge points: {', '.join(shared_tags)}"
                if shared_tags
                else "Related by learning map or exam reasoning pattern"
            ),

            "question_text": strip_leading_question_number(
                candidate.get("stem") or candidate.get("question_text") or candidate.get("raw_text"),
                candidate.get("question_number")
            ),
            "question_goal": candidate.get("question_goal"),
            "teacher_explanation": candidate.get("teacher_explanation"),
            "decisive_point": candidate.get("decisive_point"),
            "common_traps": candidate.get("common_traps"),
            "difficulty_score": candidate.get("difficulty_score"),
            "difficulty_label": candidate.get("difficulty_label"),
        })

    candidates.sort(
        key=lambda item: (-item["similarity_score"], item["question_number"])
    )

    return candidates[:limit]


def build_source_trace(question: Dict[str, Any]) -> List[Dict[str, str]]:
    return [
        {
            "source_type": "Official Question Paper",
            "status": "parsed",
            "usage": "Question text, options, visual dependency, and raw exam context"
        },
        {
            "source_type": "Official Mark Scheme",
            "status": "aligned",
            "usage": "Official answer and marks"
        },
        {
            "source_type": "Teacher Reasoning Notes",
            "status": question.get("teacher_note_status", "available"),
            "usage": "Detailed explanation, decisive point, common traps, and teaching logic"
        },
        {
            "source_type": "Syllabus Reference",
            "status": "planned",
            "usage": "Future mapping to syllabus learning objectives and assessment scope"
        },
        {
            "source_type": "Textbook / Definition List",
            "status": "planned",
            "usage": "Future mapping to chapter references, definitions, and standard wording"
        }
    ]

def calculate_text_search_score(query: str, question: Dict[str, Any]) -> float:
    query = query.lower().strip()

    if not query:
        return 0.0

    terms = [
        term
        for term in re.split(r"[\s,.;:()\-_/]+", query)
        if len(term) >= 3
    ]

    searchable_fields = [
        question.get("question_text", ""),
        question.get("raw_text", ""),
        question.get("question_goal", ""),
        question.get("teacher_explanation", ""),
        question.get("decisive_point", ""),
        question.get("common_traps", ""),
        question.get("examiner_intent", ""),
        " ".join(question.get("knowledge_points", [])),
        " ".join(question.get("topic_tags", [])),
        question.get("paper_label", ""),
    ]

    searchable_text = " ".join(str(field) for field in searchable_fields if field).lower()

    score = 0.0

    if query in searchable_text:
        score += 8.0

    for term in terms:
        if term in searchable_text:
            score += 1.0

        for tag in question.get("knowledge_points", []):
            if term in str(tag).lower():
                score += 2.0

    # Avoid weak accidental matches from generic words.
    generic_terms = {"the", "and", "with", "from", "what", "which", "this", "that", "question"}
    meaningful_terms = [term for term in terms if term not in generic_terms]

    if meaningful_terms and score < 2.0:
        return 0.0

    return score


def search_question_bank(query: str, limit: int = 8) -> List[Dict[str, Any]]:
    results = []

    for question in get_questions():
        score = calculate_text_search_score(query, question)

        if score <= 0:
            continue

        results.append({
            "question_id": question.get("question_id"),
            "paper_label": question.get("paper_label"),
            "question_number": question.get("question_number"),
            "official_answer": question.get("official_answer"),
            "question_goal": question.get("question_goal"),
            "knowledge_points": question.get("knowledge_points", []),
            "difficulty_score": question.get("difficulty_score"),
            "difficulty_label": question.get("difficulty_label"),
            "has_visual": question.get("has_visual"),
            "match_score": score,
            "preview": question.get("stem") or question.get("question_text") or question.get("raw_text")
        })

    results.sort(
        key=lambda item: (-item["match_score"], item.get("paper_label", ""), item.get("question_number") or 0)
    )

    return results[:limit]


def strip_leading_question_number(text: Any, question_number: Any) -> str:
    if text is None:
        return ""

    value = str(text).strip()

    if question_number is not None:
        number = str(question_number).strip()

        patterns = [
            rf"^\s*Q?{number}\s+",
            rf"^\s*Q?{number}[.)、:：-]\s*",
            rf"^\s*Question\s+{number}\s+",
        ]

        for pattern in patterns:
            value = re.sub(pattern, "", value, flags=re.IGNORECASE)

    value = re.sub(r"^\s*\d{1,2}\s+(?=[A-Z(])", "", value)

    return value.strip()

def build_teacher_strategy(question: Dict[str, Any]) -> Dict[str, str]:
    overrides = load_teacher_strategy_overrides()

    question_id = question.get("question_id")

    if question_id in overrides:
        return overrides[question_id]

    # 下面保留原来 fallback自动模板
    knowledge_points = question.get("knowledge_points", [])
    knowledge_text = ", ".join(knowledge_points) if knowledge_points else "the tested concept"

    decisive_point = question.get("decisive_point") or ""
    common_traps = question.get("common_traps") or ""
    question_goal = question.get("question_goal") or ""

    exam_shortcut = decisive_point or (
        f"先识别题目真正考查的任务：{question_goal}。不要急着套公式，先判断题干给出的限制条件和目标量。"
    )

    mark_scheme_preference = (
        f"这类题要尽量贴近 Mark Scheme 的 scoring logic：先写出关键比例、关键判断或关键条件，"
        f"再进行计算或推理。相关考点包括：{knowledge_text}。"
    )

    student_trap = common_traps or (
        "常见失分点是只看到表层知识点，却没有回到题目问法；或者算出了中间量，但没有转换成题目真正要求的答案。"
    )

    score_strategy = (
        "稳定拿分路径：先定位考点和题目目标，再找题干中的决定性条件，接着用官方答案偏好的逻辑组织步骤，"
        "最后回看题目问的是 identity、amount、explanation 还是 comparison，避免答非所问。"
    )

    confidence_builder = (
        "把这类题当成固定题型训练，而不是每次从零开始想。只要抓住决定性条件、避开常见陷阱，"
        "就能把知识点转化成稳定的考试得分路径。"
    )

    return {
        "exam_shortcut": exam_shortcut,
        "mark_scheme_preference": mark_scheme_preference,
        "student_trap": student_trap,
        "score_strategy": score_strategy,
        "confidence_builder": confidence_builder,
    }


def build_report(question: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "question_id": question.get("question_id"),
        "question_number": question.get("question_number"),
        "paper_label": question.get("paper_label"),
        "official_answer": question.get("official_answer"),
        "marks": question.get("marks"),
        "has_visual": question.get("has_visual"),

        "question_text": strip_leading_question_number(
            question.get("stem") or question.get("raw_text"),
            question.get("question_number")
        ),
        "options": question.get("options", {}),

        "question_goal": question.get("question_goal"),
        "knowledge_points": question.get("knowledge_points", []),
        "teacher_explanation": question.get("teacher_explanation"),
        "decisive_point": question.get("decisive_point"),
        "common_traps": question.get("common_traps"),
        "teacher_strategy": build_teacher_strategy(question),
        "strategy_rule_hits": find_strategy_rule_hits(question),
        "examiner_intent": question.get("examiner_intent"),
        "paper_id": question.get("paper_id"),
        "paper_label": question.get("paper_label"),
        "question_type": question.get("question_type", "mcq"),
        "question_number": question.get("question_number"),
        "marks": question.get("marks"),
        "mark_atoms": question.get("mark_atoms", []),
        "command_word": question.get("command_word"),
        "retrieval_tags": question.get("retrieval_tags", []),
        "score_path": question.get("score_path"),
        "subpart_label": question.get("subpart_label"),

        "learning_map": infer_learning_map(question),
        "exam_pattern": infer_exam_pattern(question),
        "exam_strategy": infer_exam_strategy(question),
        "similar_questions": get_similar_questions(question),
        "source_trace": build_source_trace(question),
            "coursebook_refs": question.get("coursebook_refs"),
            "syllabus_refs": question.get("syllabus_refs"),
            "definition_refs": question.get("definition_refs"),

            "difficulty_score": question.get("difficulty_score"),
            "difficulty_label": question.get("difficulty_label"),
            "difficulty_reason": question.get("difficulty_reason"),
            "calculation_load": question.get("calculation_load"),
            "conceptual_depth": question.get("conceptual_depth"),
            "trap_density": question.get("trap_density"),
            "cross_topic_level": question.get("cross_topic_level"),
            "time_pressure_score": question.get("time_pressure_score"),

        "metadata": {
            "exam_board": question.get("exam_board"),
            "subject": question.get("subject"),
            "syllabus_code": question.get("syllabus_code"),
            "level": question.get("level"),
            "paper_code": question.get("paper_code"),
            "paper_type": question.get("paper_type"),
            "session": question.get("session"),
            "region": question.get("region"),
        }
    }


@app.get("/")
def root() -> Dict[str, Any]:
    dataset = load_dataset()
    metadata = dataset.get("metadata", {})

    return {
        "project": "Intl-Course-AI-Coach",
        "status": "running",
        "mvp_scope": "CIE AS Chemistry 9701 Paper 12 MCQ",
        "question_count": metadata.get("question_count"),
        "teacher_explanation_count": metadata.get("teacher_explanation_count"),
        "message": "Exam Intelligence Agent backend is running."
    }

@app.get("/papers")
def list_papers() -> Dict[str, Any]:
    dataset = load_dataset()
    papers = dataset.get("papers", [])

    return {
        "count": len(papers),
        "papers": papers,
        "default_paper_id": dataset.get("metadata", {}).get("default_paper_id")
    }

@app.get("/questions")
def list_questions() -> Dict[str, Any]:
    questions = get_questions()

    items = []

    for question in questions:
        items.append({
            "question_id": question.get("question_id"),
            "question_number": question.get("question_number"),
            "official_answer": question.get("official_answer"),
            "has_visual": question.get("has_visual"),
            "knowledge_points": question.get("knowledge_points", []),
            "question_goal": question.get("question_goal"),
            "learning_map": infer_learning_map(question),
            "exam_pattern": infer_exam_pattern(question)
        })

    return {
        "count": len(items),
        "questions": items
    }


@app.get("/questions/{question_id}")
def get_question(question_id: str) -> Dict[str, Any]:
    question = find_question(question_id)
    return build_report(question)


@app.get("/demo/{question_id}")
def get_demo_report(question_id: str) -> Dict[str, Any]:
    question = find_question(question_id)

    return {
        "agent_steps": [
            "Question loaded from structured exam dataset",
            "Official answer retrieved from mark scheme",
            "Teacher reasoning retrieved from explanation dataset",
            "Learning map inferred from knowledge points and exam goal",
            "Similar exam patterns ranked by topic overlap and reasoning pattern",
            "Exam strategy and source trace generated for learning feedback"
        ],
        "report": build_report(question)
    }

@app.get("/search")
def search_questions(q: str = "", limit: int = 8) -> Dict[str, Any]:
    results = search_question_bank(q, limit)

    return {
        "query": q,
        "count": len(results),
        "results": results
    }


# ==============================
# Structured Paper 2 endpoints
# ==============================

STRUCTURED_BANK_PATH = (
    Path(__file__).resolve().parents[1]
    / "data"
    / "processed"
    / "structured_question_bank.json"
)


def load_structured_bank():
    if not STRUCTURED_BANK_PATH.exists():
        raise HTTPException(status_code=404, detail="structured_question_bank.json not found")

    with open(STRUCTURED_BANK_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


@app.get("/structured-papers")
def get_structured_papers():
    paper = load_structured_bank()

    return {
        "papers": [
            {
                "paper_id": paper.get("paper_id"),
                "paper_label": paper.get("paper_label"),
                "question_type": "structured_paper",
                "main_question_count": len(paper.get("main_questions", [])),
                "record_count": paper.get("record_count", 0),
            }
        ]
    }


@app.get("/structured-paper/{paper_id}")
def get_structured_paper(paper_id: str):
    paper = load_structured_bank()

    if paper.get("paper_id") != paper_id:
        raise HTTPException(status_code=404, detail=f"Structured paper not found: {paper_id}")

    return paper