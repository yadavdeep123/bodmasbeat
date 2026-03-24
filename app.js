const state = {
  level: 1,
  score: 0,
  lives: 3,
  streak: 0,
  tokens: [],
  lastReducedIndex: -1,
  hintUsed: false
};

const refs = {
  levelValue: document.getElementById("levelValue"),
  scoreValue: document.getElementById("scoreValue"),
  livesValue: document.getElementById("livesValue"),
  streakValue: document.getElementById("streakValue"),
  expressionBoard: document.getElementById("expressionBoard"),
  choicesBox: document.getElementById("choicesBox"),
  statusBox: document.getElementById("statusBox"),
  newRoundBtn: document.getElementById("newRoundBtn"),
  hintBtn: document.getElementById("hintBtn")
};

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function deepCopyTokens(tokens) {
  return tokens.map((t) => ({ ...t }));
}

function formatNum(n) {
  if (Number.isInteger(n)) return String(n);
  return String(Math.round((n + Number.EPSILON) * 100) / 100);
}

function operatorPriority(op) {
  if (op === "^") return 3;
  if (op === "*" || op === "/") return 2;
  if (op === "+" || op === "-") return 1;
  return 0;
}

function evaluate(a, op, b) {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "*") return a * b;
  if (op === "/") return b === 0 ? NaN : a / b;
  if (op === "^") return a ** b;
  return NaN;
}

function tokenDepths(tokens) {
  let depth = 0;
  return tokens.map((token) => {
    if (token.type === "lparen") {
      const current = depth;
      depth += 1;
      return current;
    }
    if (token.type === "rparen") {
      depth = Math.max(0, depth - 1);
      return depth;
    }
    return depth;
  });
}

function collectOperations(tokens) {
  const depths = tokenDepths(tokens);
  const operations = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type !== "op") continue;
    const left = tokens[i - 1];
    const right = tokens[i + 1];
    if (!left || !right) continue;
    if (left.type !== "num" || right.type !== "num") continue;

    operations.push({
      index: i,
      op: token.value,
      left: left.value,
      right: right.value,
      depth: depths[i],
      priority: operatorPriority(token.value)
    });
  }

  return operations;
}

function findCorrectOperation(tokens) {
  const operations = collectOperations(tokens);
  if (!operations.length) return null;

  const maxDepth = Math.max(...operations.map((o) => o.depth));
  const deepest = operations.filter((o) => o.depth === maxDepth);
  const maxPriority = Math.max(...deepest.map((o) => o.priority));
  const samePriority = deepest.filter((o) => o.priority === maxPriority);

  return samePriority[0];
}

function pruneRedundantParens(tokens) {
  let i = 0;
  while (i < tokens.length - 2) {
    if (
      tokens[i].type === "lparen" &&
      tokens[i + 1].type === "num" &&
      tokens[i + 2].type === "rparen"
    ) {
      tokens.splice(i, 3, { type: "num", value: tokens[i + 1].value });
      i = Math.max(0, i - 1);
      continue;
    }
    i += 1;
  }
}

function applyOperation(tokens, operation) {
  const copy = deepCopyTokens(tokens);
  const result = evaluate(operation.left, operation.op, operation.right);
  const rounded = Math.round((result + Number.EPSILON) * 100) / 100;

  copy.splice(operation.index - 1, 3, { type: "num", value: rounded, recent: true });
  pruneRedundantParens(copy);
  return copy;
}

function generateExpression(level) {
  const count = Math.min(3 + Math.floor(level / 2), 5);
  const nums = [];
  const ops = [];
  const opPool = ["+", "-", "*", "/"];

  for (let i = 0; i < count + 1; i += 1) {
    nums.push(rand(2, 18));
  }
  for (let i = 0; i < count; i += 1) {
    ops.push(opPool[rand(0, opPool.length - 1)]);
  }

  const tokens = [];
  for (let i = 0; i < nums.length; i += 1) {
    tokens.push({ type: "num", value: nums[i] });
    if (i < ops.length) {
      tokens.push({ type: "op", value: ops[i] });
    }
  }

  if (level >= 2 && ops.length >= 2) {
    const opIndices = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (tokens[i].type === "op") opIndices.push(i);
    }
    const chosen = opIndices[rand(0, opIndices.length - 1)];
    tokens.splice(chosen - 1, 0, { type: "lparen", value: "(" });
    tokens.splice(chosen + 3, 0, { type: "rparen", value: ")" });
  }

  return tokens;
}

function setStatus(message, mode = "") {
  refs.statusBox.textContent = message;
  refs.statusBox.className = `status ${mode}`.trim();
}

function updateHud() {
  refs.levelValue.textContent = String(state.level);
  refs.scoreValue.textContent = String(state.score);
  refs.livesValue.textContent = String(Math.max(state.lives, 0));
  refs.streakValue.textContent = String(state.streak);
}

function renderExpression() {
  refs.expressionBoard.innerHTML = "";
  state.tokens.forEach((token, idx) => {
    const div = document.createElement("div");
    div.classList.add("token");

    if (token.type === "num") {
      div.classList.add("number");
      div.textContent = formatNum(token.value);
    }
    if (token.type === "op") {
      div.classList.add("operator");
      div.textContent = token.value;
    }
    if (token.type === "lparen" || token.type === "rparen") {
      div.classList.add("group");
      div.textContent = token.value;
    }
    if (token.recent && idx === state.lastReducedIndex) {
      div.classList.add("recent");
    }

    refs.expressionBoard.appendChild(div);
  });
}

function operationNote(op) {
  if (op.depth > 0) return "Inside bracket zone";
  if (op.priority === 3) return "Order / exponent";
  if (op.priority === 2) return "Division/Multiplication stage";
  return "Addition/Subtraction stage";
}

function renderChoices() {
  refs.choicesBox.innerHTML = "";
  const operations = collectOperations(state.tokens);
  const correct = findCorrectOperation(state.tokens);

  if (!operations.length || !correct) {
    onRoundSolved();
    return;
  }

  operations.forEach((op, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice";
    btn.style.animation = `reveal 220ms ease ${idx * 70}ms both`;
    btn.innerHTML =
      `<div class="math">${formatNum(op.left)} ${op.op} ${formatNum(op.right)}</div>` +
      `<div class="note">${operationNote(op)}</div>`;

    btn.addEventListener("click", () => handleChoice(op, correct, btn));
    refs.choicesBox.appendChild(btn);
  });
}

function clearRecentFlag() {
  state.tokens.forEach((t) => {
    delete t.recent;
  });
  state.lastReducedIndex = -1;
}

function handleChoice(selected, correct, buttonEl) {
  const allButtons = [...refs.choicesBox.querySelectorAll(".choice")];
  allButtons.forEach((b) => {
    b.disabled = true;
  });

  const isCorrect = selected.index === correct.index;
  if (isCorrect) {
    buttonEl.classList.add("good");
    const nextTokens = applyOperation(state.tokens, selected);
    clearRecentFlag();
    state.tokens = nextTokens;
    state.lastReducedIndex = nextTokens.findIndex((t) => t.recent);

    const base = 12;
    const bonus = state.hintUsed ? 0 : 6;
    state.score += base + bonus + state.streak;
    state.streak += 1;
    setStatus(
      `Correct. ${formatNum(selected.left)} ${selected.op} ${formatNum(selected.right)} = ${formatNum(evaluate(selected.left, selected.op, selected.right))}`,
      "ok"
    );
  } else {
    buttonEl.classList.add("bad");
    state.lives -= 1;
    state.streak = 0;
    setStatus(
      `Not this one. BODMAS picks ${formatNum(correct.left)} ${correct.op} ${formatNum(correct.right)} first.`,
      "warn"
    );
  }

  updateHud();
  renderExpression();

  if (state.lives <= 0) {
    setTimeout(() => {
      setStatus("Game over. Starting a new run from Level 1.", "warn");
      state.level = 1;
      state.score = 0;
      state.lives = 3;
      state.streak = 0;
      startRound();
    }, 900);
    return;
  }

  setTimeout(() => {
    renderChoices();
  }, 500);
}

function onRoundSolved() {
  const finalNum = state.tokens.find((t) => t.type === "num");
  if (!finalNum) {
    startRound();
    return;
  }

  state.score += 20 + state.level * 2;
  state.level += 1;
  state.hintUsed = false;
  updateHud();
  setStatus(
    `Round cleared. Final value = ${formatNum(finalNum.value)}. Moving to Level ${state.level}.`,
    "ok"
  );

  setTimeout(() => {
    startRound();
  }, 1100);
}

function startRound() {
  state.tokens = generateExpression(state.level);
  clearRecentFlag();
  updateHud();
  renderExpression();
  renderChoices();
  setStatus("Choose the operation that must be solved next.");
}

refs.newRoundBtn.addEventListener("click", () => {
  state.hintUsed = false;
  setStatus("Fresh round generated.", "ok");
  startRound();
});

refs.hintBtn.addEventListener("click", () => {
  const next = findCorrectOperation(state.tokens);
  if (!next) return;
  state.hintUsed = true;
  setStatus(`Hint: Look at ${formatNum(next.left)} ${next.op} ${formatNum(next.right)} first.`, "ok");
});

startRound();
