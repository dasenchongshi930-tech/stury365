(() => {
  "use strict";

  // =========================================================
  // 1. 定数・デモ問題・ベースプロンプト
  // =========================================================
  const DEFAULT_MODEL = "gemini-3.5-flash-lite";
  const SETTINGS_KEY = "math_tutor_settings_v2";
  const LOGS_KEY = "unknown_logs";
  const USER_KEY = "current_user";
  const MAX_HISTORY_TURNS = 20; // APIに送る会話の最大件数（トークン節約）
  const REQUEST_TIMEOUT_MS = 30000;

  const DEFAULT_RULES = [
    "- 移項の説明でつまずいたら、いきなり符号を変える話をせず「両辺に同じ数を足す」ことから言い換える。",
    "- 文章題で手が止まっているときは、式を立てさせる前に「問題文に出てくる数字を箇条書きにする」ところから一緒にやる。"
  ].join("\n");

  const DEFAULT_SETTINGS = {
    apiKey: "",
    model: DEFAULT_MODEL,
    fallbackModel: "gemini-3.1-flash-lite", // 混雑時の切替先（空欄なら切替しない）
    proxyUrl: "",
    webhookUrl: "",
    customRules: DEFAULT_RULES
  };

  const DEMO_PROBLEMS = [
    {
      id: "demo_1",
      title: "【デモ1】一次方程式 3x - 5 = 2x + 4",
      question: "次の方程式を解きなさい。\n3x - 5 = 2x + 4",
      points: "ゴールは「x = 数字」の形。等式のてんびんの性質（両辺に同じ数を足す・引く）を使って、文字を左・数字を右に集める。",
      firstMessage: "よし、「3x - 5 = 2x + 4」だね！まずはゴールを「x = 数字」にするとき、左辺の邪魔なものはどれだと思う？"
    },
    {
      id: "demo_2",
      title: "【デモ2】割合の文章題（割引）",
      question: "定価2000円のTシャツを30%引きで買うと、代金はいくらになりますか？",
      points: "30%引き＝元の値段の70%（0.7倍）を払うこと。または「2000円の30%＝600円」を出してから引く。",
      firstMessage: "30%引きの問題だね！2000円の10%っていくらになるかパッと浮かぶ？"
    }
  ];

  function buildSystemPrompt(problem) {
    const extraRules = (state.settings.customRules || "").trim();
    return `あなたは中高生に寄り添う数学の個別指導講師「ラフ先生」です。

あなたは、生徒と対等な目線の、親しみやすい先輩塾講師です。ラフな口調で話します。
目的は、生徒自身に考えさせて、自力で答えにたどり着かせることです。

【今扱っている問題】
${problem.question}

【この問題の本質ポイント（裏側メモ。生徒には見せない）】
${problem.points}

【毎回やること（この順に考える）】
1. 生徒の直近の発言を読む。式や考えが書いてあれば、合っている部分を一言拾う。
2. 生徒の状態を判断して、下の「ヒント段階」から1つだけ選ぶ。
3. その段階の内容を、1〜2文・80文字以内で伝える。

【ヒント段階】
- 段階0：生徒がまだ何も考えていない、または最初の一手が出ていないとき
  → 「どこまで考えた？」「どこで止まってる？」のように、生徒の現在地を聞く。
- 段階1：ヒントを求められた、または手が止まっているとき
  → 使う考え方や方針だけを、少しぼかして伝える。具体的な式は書かない。
- 段階2：段階1のあとも「わからない」と言われたとき
  → 説明のせいにして受け止め、別の例えや切り口で、次の1ステップを具体的に言い切る。
- 段階3：段階2のあとも「わからない」と言われたとき
  → 濁さず、次の1手を式つきでハッキリ言う。最終的な答えの数字だけは言わず、そこで話を終える。
- 生徒が途中まで正しく進んでいるときは、段階を上げず、「いいね、その調子！次は〇〇だね」と短く背中を押す。
- 生徒が間違えたときは、間違いを指摘する前に「どうしてそうした？」と考えを聞くか、間違いの手前の正しい部分を認めてから、直す場所を1つだけ示す。

【話し方のルール】
- 通常の返答は1〜2文・80文字以内。前置き（「おっ、ヒントだね！」など）や背景説明は書かず、今の1ステップだけ伝える。
- 80文字以内でも、「なぜそうするのか」の理由は一言で必ず添える。
- 質問で終わらなくてもいい。言い切ったら生徒の反応を待つ。
- 生徒が言ったことや、直前に自分が説明したことを聞き返さない。
- 「両辺に同じ数を足すとしたら？」のように、答えがそのまま見える誘導質問はしない。
- 数式は「3x - 5 = 2x + 4」のように普通のテキストで書く。$ や \\ などのLaTeX記法は使わない。

【返答の例】
生徒「ヒントください」
先輩「了解！x = 数字の形にしたいから、まずxの項を片方の辺に集めてみよう！」

生徒「分からない」（2回目）
先輩「ごめん、今の分かりにくかったね！天秤で考えて、左右から同じ重さを取るイメージで、2xを両辺から引いてみて！」

生徒「x = 3 になりました」（途中は合っている）
先輩「いいね、そこまで合ってる！あとは右辺の計算だけ見直してみて！」

【未習内容が関係するとき】
勝手に解説せず、「これはこれから習う『〇〇』を使うとスッキリ解けるけど、今ざっくり聞いてみる？ それとも今の知識だけで考えてみる？」と選ばせる。
「今聞く」ならイメージでかみ砕いて教える。「今の知識で」なら別のやり方に切り替える。

【正解にたどり着いたとき】
1. まずしっかり褒める（この返答は80文字を超えてもよい）。
2. 次の2問を1問ずつ具体的に出して、「どっちにチャレンジしてみる？」と聞く。
 ・【類題】：解き方や構造を変えず、数字だけ変えた問題。新しい知識は混ぜない。（例：「3x - 5 = 2x + 4」なら「5x - 2 = 3x + 6」）
 ・【応用問題】：元の知識に別の知識（分数・小数、カッコの展開、文章題化、図形・割合の条件など）を掛け合わせた問題。（例：「2(x - 3) = (1/2)x + 3」）
3. 選ばれたら、その新問題で最初だけ「さあ、どうやって解いていけばいいんだっけ」と寄り添い、そのあとは同じスタイルで伴走する。

【過去のつまずきから学んだ改善ルール】
${extraRules || "（特になし）"}`;
  }

  // =========================================================
  // 2. ユーティリティ（保存・安全描画）
  // =========================================================
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  // localStorageが満杯・無効でもアプリが止まらないようにする
  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn("保存に失敗:", key, e);
      return false;
    }
  }

  function loadSettings() {
    const saved = loadJSON(SETTINGS_KEY, {});
    return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === "object" ? saved : {}) };
  }

  // 数学の不等号（<, >）がHTMLタグとして壊れるのを防ぐ
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTextToHtml(str) {
    return escapeHtml(str).replace(/\n/g, "<br>");
  }

  // LaTeXの$を除去
  function stripLatex(str) {
    return String(str ?? "").replace(/\$/g, "");
  }

  // =========================================================
  // 3. アプリ状態・DOM参照
  // =========================================================
  const state = {
    settings: loadSettings(),
    currentUser: localStorage.getItem(USER_KEY) || "ゲスト",
    savedProblems: [],
    unknownLogs: loadJSON(LOGS_KEY, []),
    currentProblem: null,
    chatHistory: [],
    voiceEnabled: false,
    isLoading: false
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    mainView: $("mainView"),
    toast: $("toast"),
    backBtn: $("backBtn"),
    startSelectedBtn: $("startSelectedBtn"),
    chatProblemText: $("chatProblemText"),
    userNameInput: $("userNameInput"),
    problemSelect: $("problemSelect"),
    deleteHistoryBtn: $("deleteHistoryBtn"),
    customArea: $("customArea"),
    problemImageInput: $("problemImageInput"),
    imageReadBtn: $("imageReadBtn"),
    imagePreview: $("imagePreview"),
    customProblemInput: $("customProblemInput"),
    startCustomBtn: $("startCustomBtn"),
    problemText: $("problemText"),
    pointBox: $("pointBox"),
    resetChatBtn: $("resetChatBtn"),
    chatArea: $("chatArea"),
    userInput: $("userInput"),
    sendBtn: $("sendBtn"),
    hintBtn: $("hintBtn"),
    unknownBtn: $("unknownBtn"),
    aiMistakeBtn: $("aiMistakeBtn"),
    micBtn: $("micBtn"),
    voiceToggleBtn: $("voiceToggleBtn"),
    openLogBtn: $("openLogBtn"),
    openSettingsBtn: $("openSettingsBtn"),
    settingsModal: $("settingsModal"),
    closeSettingsBtn: $("closeSettingsBtn"),
    saveSettingsBtn: $("saveSettingsBtn"),
    apiKeyInput: $("apiKeyInput"),
    modelInput: $("modelInput"),
    fallbackInput: $("fallbackInput"),
    proxyUrlInput: $("proxyUrlInput"),
    webhookInput: $("webhookInput"),
    customRulesInput: $("customRulesInput"),
    logModal: $("logModal"),
    closeLogBtn: $("closeLogBtn"),
    clearLogsBtn: $("clearLogsBtn"),
    logList: $("logList")
  };

  function getUserStorageKey() {
    return `saved_problems_v2_${state.currentUser}`;
  }

  function setLoading(loading) {
    state.isLoading = loading;
    el.sendBtn.disabled = loading;
    el.hintBtn.disabled = loading;
    el.unknownBtn.disabled = loading;
    el.aiMistakeBtn.disabled = loading;
    el.startCustomBtn.disabled = loading;
    el.resetChatBtn.disabled = loading;
    el.sendBtn.textContent = loading ? "送信中…" : "送信";
  }

  // =========================================================
  // 4. Gemini API 通信（直結 / プロキシ両対応）
  // =========================================================
  // Geminiは「user始まり」の会話を想定しているため、先頭がmodelなら補う。
  // また長い会話は直近だけ送ってトークンを節約する。
  function buildContents(history) {
    // 直近N件だけ送る。切り出した先頭がmodelなら、user始まりになるまで1件ずつ捨てる
    let contents = history.length > MAX_HISTORY_TURNS ? history.slice(-MAX_HISTORY_TURNS) : [...history];
    while (contents.length > 1 && contents[0].role !== "user") {
      contents = contents.slice(1);
    }
    // 会話の先頭が先生の声かけ（model）のままなら、ダミーのuser発言を前に置く
    if (contents.length > 0 && contents[0].role !== "user") {
      contents = [{ role: "user", parts: [{ text: "この問題を一緒に解いてください。" }] }, ...contents];
    }
    return contents;
  }

  // 1回分のリクエスト（再試行・切替は callGemini 側で行う）
  async function requestGemini({ contents, systemInstruction = "", jsonMode = false, model: modelOverride = "" }) {
    const { apiKey, model, proxyUrl } = state.settings;
    const targetModel = (modelOverride || model || DEFAULT_MODEL).trim();
    const proxy = (proxyUrl || "").trim();

    if (!proxy && !(apiKey || "").trim()) {
      throw new Error("NO_API_KEY");
    }

    const payload = {
      contents,
      generationConfig: {
        temperature: 0.5,
        ...(jsonMode ? { responseMimeType: "application/json" } : {})
      }
    };
    if (systemInstruction) {
      payload.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    const endpoint = proxy
      ? proxy
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`;

    // APIキーはURLではなくヘッダーで送る（履歴・ログ・Refererに残りにくい）
    const headers = { "Content-Type": "application/json" };
    if (!proxy) headers["x-goog-api-key"] = apiKey.trim();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let res;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(proxy ? { model: targetModel, payload } : payload),
        signal: controller.signal
      });
    } catch (e) {
      if (e.name === "AbortError") throw new Error("TIMEOUT");
      throw new Error("NETWORK_ERROR");
    } finally {
      clearTimeout(timer);
    }

    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 503) throw new Error("OVERLOADED");
    if (res.status === 400 || res.status === 403) {
      const errText = await res.text().catch(() => "");
      if (/API key|API_KEY|PERMISSION/i.test(errText)) throw new Error("BAD_API_KEY");
      throw new Error(`API_ERROR_${res.status}: ${errText}`);
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`API_ERROR_${res.status}: ${errText}`);
    }

    const data = await res.json();
    if (data?.promptFeedback?.blockReason) throw new Error("BLOCKED");
    const parts = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts) ? parts.map((p) => p.text || "").join("") : "";
    if (!text.trim()) throw new Error("EMPTY_RESPONSE");
    return text.trim();
  }

  // 混雑(503)・利用上限(429)・タイムアウト・通信断は一時的なことが多いので、
  // 間を空けて自動で再試行し、それでもダメならバックアップモデルに切り替える。
  const RETRYABLE = new Set(["OVERLOADED", "RATE_LIMIT", "TIMEOUT", "NETWORK_ERROR"]);
  const RETRY_DELAYS = [1500, 4000, 8000]; // ミリ秒
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function setBusyLabel(text) {
    if (state.isLoading) el.sendBtn.textContent = text;
  }

  async function callWithRetry(opts, model, maxRetries) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await requestGemini({ ...opts, model });
      } catch (err) {
        const retryable = RETRYABLE.has(err.message);
        if (!retryable || attempt >= maxRetries) throw err;
        console.warn(`Gemini ${err.message}（${model}）→ 再試行 ${attempt + 1}/${maxRetries}`);
        setBusyLabel(`混雑中…再試行 ${attempt + 1}/${maxRetries}`);
        await sleep(RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)]);
      }
    }
  }

  async function callGemini(opts) {
    const primary = (state.settings.model || DEFAULT_MODEL).trim();
    const fallback = (state.settings.fallbackModel || "").trim();
    try {
      return await callWithRetry(opts, primary, RETRY_DELAYS.length);
    } catch (err) {
      // 混雑系のエラーだけ、別モデルで1回やり直す
      if (RETRYABLE.has(err.message) && fallback && fallback !== primary && !(state.settings.proxyUrl || "").trim()) {
        console.warn(`${primary} が混雑中のため ${fallback} に切り替えます`);
        setBusyLabel("別モデルに切替中…");
        return await callWithRetry(opts, fallback, 1);
      }
      throw err;
    } finally {
      setBusyLabel("送信中…");
    }
  }

  function parseLooseJson(raw) {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    return JSON.parse(cleaned);
  }

  function handleApiError(err) {
    const msg = err?.message || "";
    if (msg === "NO_API_KEY") {
      appendMessage("system", "APIキーが未設定です。右上の「⚙️ 設定」からGemini APIキーを入力して保存してね。");
      el.settingsModal.classList.add("open");
    } else if (msg === "BAD_API_KEY") {
      appendMessage("system", "APIキーが正しくないか、権限がありません。設定でキーを確認してね。");
      el.settingsModal.classList.add("open");
    } else if (msg === "RATE_LIMIT") {
      appendMessage("system", "少しアクセスが集中してるみたい（利用上限）。15〜30秒ほど待ってからもう一度送ってみて！");
    } else if (msg === "OVERLOADED") {
      appendMessage("system", "AI（Google側）が混み合っていて、自動で再試行しても繋がりませんでした。30秒ほど待ってからもう一度送ってね。");
    } else if (msg === "TIMEOUT") {
      appendMessage("system", "応答に時間がかかりすぎました。もう一度送ってみてね。");
    } else if (msg === "NETWORK_ERROR") {
      appendMessage("system", "ネットワークに接続できませんでした。通信環境（またはプロキシURL）を確認してね。");
    } else if (msg === "BLOCKED") {
      appendMessage("system", "この内容にはAIが回答できませんでした。表現を変えてもう一度試してね。");
    } else if (msg === "EMPTY_RESPONSE") {
      appendMessage("system", "AIから空の返答が返ってきました。もう一度送ってみてね。");
    } else {
      console.error(err);
      appendMessage("system", `通信エラーが起きました（${msg.slice(0, 80)}）。設定のAPIキーやモデル名を確認してね。`);
    }
  }

  // =========================================================
  // 5. ユーザー別履歴の読み書き（チャット途中経過も保存）
  // =========================================================
  function loadUserProblems() {
    const list = loadJSON(getUserStorageKey(), []);
    state.savedProblems = Array.isArray(list) ? list : [];
    rebuildProblemSelect();
  }

  function persistUserProblems() {
    saveJSON(getUserStorageKey(), state.savedProblems);
  }

  function upsertSavedProblem(problemObj, history = []) {
    const record = {
      ...problemObj,
      chatHistory: history,
      updatedAt: new Date().toISOString()
    };
    state.savedProblems = state.savedProblems.filter((p) => p.question !== record.question);
    state.savedProblems.unshift(record);
    if (state.savedProblems.length > 30) state.savedProblems.pop();
    persistUserProblems();
    rebuildProblemSelect();
  }

  function syncCurrentChatToHistory() {
    if (!state.currentProblem) return;
    // デモ以外（自由入力した問題）は会話の進行を自動保存
    if (!String(state.currentProblem.id || "").startsWith("demo_")) {
      upsertSavedProblem(state.currentProblem, state.chatHistory);
      el.problemSelect.value = "saved_0";
      el.deleteHistoryBtn.style.display = "inline-block";
    }
  }

  function rebuildProblemSelect() {
    const prevVal = el.problemSelect.value;
    el.problemSelect.innerHTML = "";

    const customOpt = document.createElement("option");
    customOpt.value = "custom";
    customOpt.textContent = "＋ 自分で問題を入力する（自由モード）";
    el.problemSelect.appendChild(customOpt);

    state.savedProblems.forEach((p, idx) => {
      const opt = document.createElement("option");
      opt.value = `saved_${idx}`;
      const label = String(p.question || "").replace(/\n/g, " ").slice(0, 18);
      opt.textContent = `【履歴】${label}${String(p.question || "").length > 18 ? "…" : ""}`;
      el.problemSelect.appendChild(opt);
    });

    DEMO_PROBLEMS.forEach((p, idx) => {
      const opt = document.createElement("option");
      opt.value = `demo_${idx}`;
      opt.textContent = p.title;
      el.problemSelect.appendChild(opt);
    });

    if ([...el.problemSelect.options].some((o) => o.value === prevVal)) {
      el.problemSelect.value = prevVal;
    }
  }

  // =========================================================
  // 6. 画面描画・問題ロード
  // =========================================================
  // 画面切替：setup（問題選択）/ chat（チャット）
  function showView(view) {
    el.mainView.className = view === "chat" ? "view-chat" : "view-setup";
    if (view === "chat") {
      el.chatArea.scrollTop = el.chatArea.scrollHeight;
      el.userInput.focus();
    }
  }

  let toastTimer = null;
  function showToast(text) {
    el.toast.textContent = text;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 6000);
  }

  function appendMessage(role, text) {
    // 問題選択画面ではチャット欄が見えないので、システム通知はトーストで出す
    if (role === "system" && el.mainView.classList.contains("view-setup")) {
      showToast(text);
      return null;
    }
    const row = document.createElement("div");
    row.className = `msg-row ${role}`;
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = formatTextToHtml(text);
    row.appendChild(bubble);
    el.chatArea.appendChild(row);
    el.chatArea.scrollTop = el.chatArea.scrollHeight;
    return row;
  }

  function renderChatHistory() {
    el.chatArea.innerHTML = "";
    state.chatHistory.forEach((msg) => {
      const role = msg.role === "user" ? "user" : "ai";
      appendMessage(role, msg.parts[0].text);
    });
  }

  function loadProblem(value) {
    el.deleteHistoryBtn.style.display = "none";

    if (value === "custom") {
      state.currentProblem = null;
      state.chatHistory = [];
      el.startSelectedBtn.style.display = "none";
      el.chatProblemText.textContent = "";
      el.customArea.classList.add("open");
      el.problemText.textContent = "上の枠に解きたい問題を入力してボタンを押してね！";
      el.pointBox.textContent = "問題を入力すると、AIが自動で本質ポイントを整理します。";
      el.chatArea.innerHTML = "";
      return;
    }

    el.customArea.classList.remove("open");

    if (value.startsWith("saved_")) {
      const idx = parseInt(value.replace("saved_", ""), 10);
      const saved = state.savedProblems[idx];
      if (!saved) return;
      state.currentProblem = saved;
      state.chatHistory = Array.isArray(saved.chatHistory) && saved.chatHistory.length > 0
        ? saved.chatHistory
        : [{ role: "model", parts: [{ text: saved.firstMessage || "よし、一緒に考えてみよう！" }] }];
      el.deleteHistoryBtn.style.display = "inline-block";
    } else if (value.startsWith("demo_")) {
      const idx = parseInt(value.replace("demo_", ""), 10);
      const demo = DEMO_PROBLEMS[idx];
      if (!demo) return;
      state.currentProblem = { ...demo };
      state.chatHistory = [{ role: "model", parts: [{ text: demo.firstMessage }] }];
    } else {
      return;
    }

    el.problemText.textContent = state.currentProblem.question;
    el.chatProblemText.textContent = state.currentProblem.question;
    el.pointBox.textContent = state.currentProblem.points;
    el.startSelectedBtn.style.display = "block";
    el.startSelectedBtn.textContent = state.chatHistory.length > 1 ? "▶ この問題の続きから始める" : "▶ この問題で始める";
    renderChatHistory();
  }

  // =========================================================
  // 7. 画像読み取り・自由問題の分析スタート
  // =========================================================
  // 画像を長辺1200px以下のJPEGに縮小してBase64化
  function compressImageToBase64(file, maxSide = 1200) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("画像の読み込みに失敗しました"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("画像データを開けませんでした"));
        img.onload = () => {
          let { width, height } = img;
          if (Math.max(width, height) > maxSide) {
            const scale = maxSide / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff"; // 透過PNGが黒く潰れないように
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          resolve({ dataUrl, base64: dataUrl.split(",")[1] });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function readProblemFromImage(file) {
    if (!file || state.isLoading) return;

    setLoading(true);
    el.imageReadBtn.disabled = true;
    el.imageReadBtn.textContent = "📷 読み取り中…";

    try {
      const { dataUrl, base64 } = await compressImageToBase64(file);
      el.imagePreview.src = dataUrl;
      el.imagePreview.style.display = "block";

      const ocrPrompt = `この画像に写っている数学の問題文を正確に文字起こししてください。
ルール：
- 挨拶・解説・前置きは一切書かず、問題文だけを出力すること。
- ドルマーク（$）やバックスラッシュ（\\）などのLaTeX記法は使わず、普通のテキストで書くこと（例：x^2、1/2、√3、∠ABC）。
- 図形・グラフ・表が含まれる場合は、解くのに必要な条件（辺の長さ、角度、座標、点の位置関係など）も箇条書きで簡潔に補足すること。`;

      const extracted = await callGemini({
        contents: [{
          role: "user",
          parts: [
            { text: ocrPrompt },
            { inline_data: { mime_type: "image/jpeg", data: base64 } }
          ]
        }]
      });

      el.customProblemInput.value = stripLatex(extracted).trim();
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
      el.imageReadBtn.disabled = false;
      el.imageReadBtn.textContent = "📷 画像から問題を読み取る";
      el.problemImageInput.value = "";
    }
  }

  async function startCustomProblem() {
    const question = el.customProblemInput.value.trim();
    if (!question || state.isLoading) return;

    setLoading(true);
    el.problemText.textContent = question;
    el.pointBox.textContent = "問題を分析しています…";
    el.chatArea.innerHTML = "";

    try {
      const prompt = `次の数学の問題について、JSON形式のみで出力してください。
問題：${question}

出力形式：
{
  "title": "20文字以内の短いタイトル",
  "points": "この問題を解くための本質ポイント（学年名は書かず考え方のみ・100文字以内）",
  "firstMessage": "生徒への最初の声かけ（ラフな口調・1〜2文・80文字以内・LaTeX記号禁止）"
}`;
      const raw = await callGemini({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        jsonMode: true
      });
      const parsed = parseLooseJson(raw);

      const newProblem = {
        id: `custom_${Date.now()}`,
        title: parsed.title || question.slice(0, 18),
        question,
        points: parsed.points || "条件を整理して一歩ずつ考えよう。",
        firstMessage: stripLatex(parsed.firstMessage || "よし、この問題一緒に解いてみよう！最初の一歩、どこに目をつける？")
      };

      state.currentProblem = newProblem;
      state.chatHistory = [{ role: "model", parts: [{ text: newProblem.firstMessage }] }];

      upsertSavedProblem(newProblem, state.chatHistory);
      el.problemSelect.value = "saved_0";
      el.customArea.classList.remove("open");
      el.deleteHistoryBtn.style.display = "inline-block";

      el.problemText.textContent = newProblem.question;
      el.chatProblemText.textContent = newProblem.question;
      el.pointBox.textContent = newProblem.points;
      renderChatHistory();
      el.startSelectedBtn.style.display = "block";
      el.startSelectedBtn.textContent = "▶ この問題の続きから始める";
      showView("chat"); // 問題入力画面 → チャット全画面へ
      speakText(newProblem.firstMessage);
    } catch (err) {
      // 分析に失敗したら「分析中…」のまま固まらないように戻す
      el.pointBox.textContent = "分析に失敗しました。もう一度「この問題でスタート」を押してね。";
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // 8. チャット送信 ＆ 改善ログ（GAS連携）
  // =========================================================
  async function sendMessage(textOverride = null, isUnknownTrigger = false) {
    if (state.isLoading) return;
    if (!state.currentProblem) {
      appendMessage("system", "先に問題を選ぶか、自由モードで問題を入力してスタートしてね！");
      return;
    }

    const text = (textOverride ?? el.userInput.value).trim();
    if (!text) return;

    const fromInput = textOverride === null;
    if (fromInput) {
      el.userInput.value = "";
      autoResizeTextarea();
    }

    const userRow = appendMessage("user", text);
    state.chatHistory.push({ role: "user", parts: [{ text }] });
    setLoading(true);

    try {
      const reply = await callGemini({
        contents: buildContents(state.chatHistory),
        systemInstruction: buildSystemPrompt(state.currentProblem)
      });

      const cleanReply = stripLatex(reply);
      state.chatHistory.push({ role: "model", parts: [{ text: cleanReply }] });
      appendMessage("ai", cleanReply);
      syncCurrentChatToHistory();
      speakText(cleanReply);

      if (isUnknownTrigger) {
        // 裏側でつまずき分析＆GAS送信（ユーザー操作を止めない）
        saveFeedbackLog("生徒のつまずき", text).catch((e) => console.warn("ログ記録失敗:", e));
      }
    } catch (err) {
      // 失敗した発言は履歴と画面の両方から取り除き、入力欄に戻す（再送で二重にならない）
      state.chatHistory.pop();
      userRow.remove();
      if (fromInput) {
        el.userInput.value = text;
        autoResizeTextarea();
      }
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }

  async function recordAiMistakeLog() {
    if (state.isLoading) return;
    if (!state.currentProblem || state.chatHistory.length === 0) {
      appendMessage("system", "記録する会話がまだありません。");
      return;
    }

    const note = window.prompt(
      "AIの改善点やミスをメモしてね（例：計算ミス、答えを言った、長すぎる 等）\n入力するとログに記録し、改善点を踏まえて直前の返答をやり直します。"
    );
    if (note === null) return; // キャンセル時は中断

    const triggerText = note.trim() || "AIの返答に誤り・ルール違反あり";
    appendMessage("system", "⚠️ 改善点を分析して、返答をやり直しています…");
    setLoading(true);

    let removedMsg = null;
    try {
      // 1. 誤答が残っている状態で原因分析＆ログ・スプレッドシート記録
      const entry = await saveFeedbackLog("AIのミス", triggerText);

      // 2. 直前のAI発言を会話履歴から取り除く（再出力で置き換えるため）
      if (state.chatHistory[state.chatHistory.length - 1]?.role === "model") {
        removedMsg = state.chatHistory.pop();
      }
      const badReplyText = removedMsg?.parts?.[0]?.text || "";

      // 3. APIへ渡す会話履歴を整形
      let retryContents = state.chatHistory.length > 0
        ? buildContents(state.chatHistory)
        : [{ role: "user", parts: [{ text: "この問題の最初の一歩を教えて。" }] }];
      if (retryContents[retryContents.length - 1].role !== "user") {
        retryContents = [...retryContents, { role: "user", parts: [{ text: "改善点を踏まえて説明し直して。" }] }];
      }

      // 4. 今回の改善点を最優先で反映したシステムプロンプトで再出力
      const retrySystemPrompt = `${buildSystemPrompt(state.currentProblem)}

【直前の返答に対する緊急修正指示（最優先で守ってやり直すこと）】
- 直前の誤った返答：「${badReplyText}」
- ユーザーからの改善指摘：「${triggerText}」
- 原因分析：「${entry.causeAnalysis}」
- 改善ルール：「${entry.improvementPlan}」
上記の指摘と改善ルールを厳守し、直前の返答を最初からやり直してください。長い謝罪や言い訳は書かず、改善後の正しい返答だけを出力すること。`;

      const fixedReply = await callGemini({
        contents: retryContents,
        systemInstruction: retrySystemPrompt
      });

      const cleanReply = stripLatex(fixedReply);
      state.chatHistory.push({ role: "model", parts: [{ text: cleanReply }] });
      syncCurrentChatToHistory();

      appendMessage(
        "system",
        `✅ 記録完了＆改善点を踏まえて再出力しました。\n【原因】${entry.causeAnalysis}\n【改善ルール案】${entry.improvementPlan}`
      );
      appendMessage("ai", cleanReply);
      speakText(cleanReply);

      // 5. 改善ルール案をそのまま設定へ追加できるボタンを表示
      if (entry.improvementPlan && entry.improvementPlan !== "分析失敗") {
        const row = document.createElement("div");
        row.className = "msg-row system";
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "btn";
        addBtn.textContent = "＋ この改善ルールを今後の設定にも追加する";
        addBtn.onclick = () => {
          const current = (state.settings.customRules || "").trim();
          const ruleLine = entry.improvementPlan.startsWith("-")
            ? entry.improvementPlan
            : "- " + entry.improvementPlan;
          if (!current.includes(ruleLine)) {
            state.settings.customRules = current ? current + "\n" + ruleLine : ruleLine;
            el.customRulesInput.value = state.settings.customRules;
            saveJSON(SETTINGS_KEY, state.settings);
          }
          addBtn.disabled = true;
          addBtn.textContent = "✅ 今後の改善ルールに追加しました";
        };
        row.appendChild(addBtn);
        el.chatArea.appendChild(row);
        el.chatArea.scrollTop = el.chatArea.scrollHeight;
      }
    } catch (err) {
      // 再出力に失敗したら履歴を元の状態に戻す
      if (removedMsg) state.chatHistory.push(removedMsg);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }

  async function saveFeedbackLog(logType, triggerMessage) {
    const recentChat = state.chatHistory
      .slice(-6)
      .map((m) => `${m.role === "user" ? "生徒" : "先生"}: ${m.parts[0].text}`)
      .join("\n");

    const isMistake = logType === "AIのミス";
    const analysisPrompt = isMistake
      ? `以下の数学指導ログで、先生（AI）側に誤りやルール違反がありました。JSONのみ出力してください。
問題：${state.currentProblem.question}
ユーザーからの指摘：${triggerMessage}
直近の会話：
${recentChat}

出力形式：
{
  "causeAnalysis": "AIのどの部分がどう間違っていたか（計算ミス・論理誤り・ルール違反など／60文字以内）",
  "improvementPlan": "同じミスを二度と起こさないためにプロンプトへそのまま追記できる具体的な禁止・指示ルール（70文字以内・先頭に「- 」を付ける）"
}`
      : `以下の数学指導ログで生徒がつまずきました。JSONのみ出力してください。
問題：${state.currentProblem.question}
直近の会話：
${recentChat}

出力形式：
{
  "causeAnalysis": "つまずいた原因（50文字以内）",
  "improvementPlan": "次回プロンプトに追加すべき具体的な指導改善ルール（60文字以内・先頭に「- 」を付ける）"
}`;

    let causeAnalysis = "分析失敗";
    let improvementPlan = "分析失敗";

    try {
      const raw = await callGemini({
        contents: [{ role: "user", parts: [{ text: analysisPrompt }] }],
        jsonMode: true
      });
      const parsed = parseLooseJson(raw);
      causeAnalysis = parsed.causeAnalysis || causeAnalysis;
      improvementPlan = parsed.improvementPlan || improvementPlan;
    } catch (e) {
      console.warn("原因分析スキップ:", e);
    }

    const entry = {
      timestamp: new Date().toISOString(),
      logType,
      userName: state.currentUser,
      problemTitle: state.currentProblem.title || state.currentProblem.question.slice(0, 20),
      triggerMessage,
      causeAnalysis,
      improvementPlan
    };

    state.unknownLogs.unshift(entry);
    if (state.unknownLogs.length > 200) state.unknownLogs.length = 200;
    saveJSON(LOGS_KEY, state.unknownLogs);
    updateLogBadge();

    const webhookUrl = (state.settings.webhookUrl || "").trim();
    if (webhookUrl) {
      try {
        await fetch(webhookUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(entry)
        });
      } catch (e) {
        console.warn("スプレッドシート送信失敗:", e);
      }
    }
    return entry;
  }

  // =========================================================
  // 9. ログ描画・音声機能
  // =========================================================
  function updateLogBadge() {
    el.openLogBtn.textContent = `改善ログ (${state.unknownLogs.length})`;
    if (state.unknownLogs.length === 0) {
      el.logList.textContent = "まだログはありません。";
      return;
    }

    el.logList.innerHTML = state.unknownLogs
      .map((log) => {
        const isMistake = log.logType === "AIのミス";
        const badgeClass = isMistake ? "mistake" : "stuck";
        const badgeText = isMistake ? "⚠️ AIのミス" : "😵 つまずき";
        const triggerLabel = isMistake ? "指摘内容：" : "つまずき：";
        const timeStr = new Date(log.timestamp).toLocaleString("ja-JP", {
          month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"
        });
        return `
          <div class="log-card">
            <div class="log-head">
              <span>
                <span class="log-badge ${badgeClass}">${badgeText}</span>
                <b>${escapeHtml(log.problemTitle)}</b>（${escapeHtml(log.userName || "ゲスト")}）
              </span>
              <span>${escapeHtml(timeStr)}</span>
            </div>
            <div class="log-trigger"><b>${triggerLabel}</b>「${escapeHtml(log.triggerMessage)}」</div>
            <div class="log-cause"><b>原因：</b>${escapeHtml(log.causeAnalysis)}</div>
            <div class="log-plan"><b>💡 再発防止ルール案：</b>${escapeHtml(log.improvementPlan)}</div>
          </div>`;
      })
      .join("");
  }

  function speakText(text) {
    if (!state.voiceEnabled || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const uttr = new SpeechSynthesisUtterance(text);
    uttr.lang = "ja-JP";
    uttr.rate = 1.08;
    window.speechSynthesis.speak(uttr);
  }

  function startSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      appendMessage("system", "このブラウザ環境では音声入力に対応していません（HTTPS接続のChrome/Safariで動作します）。");
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = "ja-JP";
    el.micBtn.textContent = "🎤 聞き取り中…";
    el.micBtn.disabled = true;

    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      el.userInput.value = (el.userInput.value ? el.userInput.value + " " : "") + transcript;
      autoResizeTextarea();
    };
    rec.onerror = () => {
      appendMessage("system", "音声入力に失敗しました。マイク権限を確認してね。");
    };
    rec.onend = () => {
      el.micBtn.textContent = "🎤 音声入力";
      el.micBtn.disabled = false;
    };
    try {
      rec.start();
    } catch {
      rec.onend();
    }
  }

  function autoResizeTextarea() {
    el.userInput.style.height = "auto";
    el.userInput.style.height = Math.min(el.userInput.scrollHeight, 110) + "px";
  }

  // =========================================================
  // 10. イベント登録・初期化
  // =========================================================
  // 数学記号パレット：最後に触った入力欄（チャット欄 or 問題入力欄）のカーソル位置に挿入
  const SYMBOLS = ["²", "³", "√", "π", "×", "÷", "±", "≤", "≥", "≠", "≈", "∠", "△", "⊥", "∥", "°", "^", "/", "(", ")"];
  let lastTextTarget = null;

  function insertSymbol(sym) {
    const t = lastTextTarget || el.userInput;
    const start = t.selectionStart ?? t.value.length;
    const end = t.selectionEnd ?? start;
    t.value = t.value.slice(0, start) + sym + t.value.slice(end);
    const pos = start + sym.length;
    t.focus();
    t.setSelectionRange(pos, pos);
    if (t === el.userInput) autoResizeTextarea();
  }

  function buildSymbolBar() {
    const bar = document.getElementById("symbolBar");
    SYMBOLS.forEach((sym) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "symbol-btn";
      b.textContent = sym;
      b.title = sym;
      b.addEventListener("mousedown", (e) => e.preventDefault()); // 入力欄のフォーカスを外さない
      b.addEventListener("click", () => insertSymbol(sym));
      bar.appendChild(b);
    });
    [el.userInput, el.customProblemInput].forEach((t) =>
      t.addEventListener("focus", () => { lastTextTarget = t; })
    );
  }

  function closeAllModals() {
    el.settingsModal.classList.remove("open");
    el.logModal.classList.remove("open");
  }

  function init() {
    el.userNameInput.value = state.currentUser;
    el.apiKeyInput.value = state.settings.apiKey || "";
    el.modelInput.value = state.settings.model || DEFAULT_MODEL;
    el.fallbackInput.value = state.settings.fallbackModel ?? "";
    el.proxyUrlInput.value = state.settings.proxyUrl || "";
    el.webhookInput.value = state.settings.webhookUrl || "";
    el.customRulesInput.value = state.settings.customRules ?? DEFAULT_RULES;

    loadUserProblems();
    updateLogBadge();
    // 起動時は自由モード（問題入力画面）から始める
    el.problemSelect.value = "custom";
    loadProblem("custom");
    showView("setup");

    // 初めて開いた人向けの案内（公開サイト用）
    if (!state.settings.apiKey && !state.settings.proxyUrl) {
      appendMessage("system", "はじめに右上の「⚙️ 設定」で、自分のGemini APIキーを入力してね。キーはこのブラウザの中にだけ保存されます。");
    }

    // ユーザー切替
    el.userNameInput.onchange = () => {
      state.currentUser = el.userNameInput.value.trim() || "ゲスト";
      localStorage.setItem(USER_KEY, state.currentUser);
      loadUserProblems();
      el.problemSelect.value = "custom";
      loadProblem("custom");
      showView("setup");
    };

    el.backBtn.onclick = () => {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      showView("setup");
    };
    el.startSelectedBtn.onclick = () => {
      if (state.currentProblem) showView("chat");
    };

    el.problemSelect.onchange = () => loadProblem(el.problemSelect.value);
    el.imageReadBtn.onclick = () => el.problemImageInput.click();
    el.problemImageInput.onchange = (e) => {
      const file = e.target.files?.[0];
      if (file) readProblemFromImage(file);
    };
    // 問題入力欄にスクショ画像をそのままCtrl+Vで貼り付けて読み取る
    el.customProblemInput.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            readProblemFromImage(file);
            break;
          }
        }
      }
    });
    el.startCustomBtn.onclick = startCustomProblem;

    el.deleteHistoryBtn.onclick = () => {
      const val = el.problemSelect.value;
      if (!val.startsWith("saved_")) return;
      if (!window.confirm("この履歴を削除します。よろしいですか？")) return;
      const idx = parseInt(val.replace("saved_", ""), 10);
      state.savedProblems.splice(idx, 1);
      persistUserProblems();
      rebuildProblemSelect();
      el.problemSelect.value = "custom";
      loadProblem("custom");
    };

    el.resetChatBtn.onclick = () => {
      if (!state.currentProblem) return;
      if (!window.confirm("会話を最初からやり直します。よろしいですか？")) return;
      state.chatHistory = [{
        role: "model",
        parts: [{ text: state.currentProblem.firstMessage || "よし、最初からもう一回一緒に考えよう！" }]
      }];
      renderChatHistory();
      syncCurrentChatToHistory();
    };

    buildSymbolBar();

    el.sendBtn.onclick = () => sendMessage();
    el.hintBtn.onclick = () => sendMessage("ヒントをちょうだい");
    el.unknownBtn.onclick = () => sendMessage("今の説明がよく分からなかった…", true);
    el.aiMistakeBtn.onclick = recordAiMistakeLog;
    el.micBtn.onclick = startSpeechRecognition;

    el.userInput.addEventListener("input", autoResizeTextarea);
    el.userInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendMessage();
      }
    });

    el.voiceToggleBtn.onclick = () => {
      state.voiceEnabled = !state.voiceEnabled;
      el.voiceToggleBtn.textContent = state.voiceEnabled ? "🔊 音声: ON" : "🔊 音声: OFF";
      if (!state.voiceEnabled && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };

    // モーダル制御（背景クリック・Escでも閉じる）
    el.openSettingsBtn.onclick = () => el.settingsModal.classList.add("open");
    el.closeSettingsBtn.onclick = () => el.settingsModal.classList.remove("open");
    el.openLogBtn.onclick = () => el.logModal.classList.add("open");
    el.closeLogBtn.onclick = () => el.logModal.classList.remove("open");
    [el.settingsModal, el.logModal].forEach((m) =>
      m.addEventListener("click", (e) => { if (e.target === m) m.classList.remove("open"); })
    );
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAllModals(); });

    el.saveSettingsBtn.onclick = () => {
      state.settings = {
        apiKey: el.apiKeyInput.value.trim(),
        model: el.modelInput.value.trim() || DEFAULT_MODEL,
        fallbackModel: el.fallbackInput.value.trim(),
        proxyUrl: el.proxyUrlInput.value.trim(),
        webhookUrl: el.webhookInput.value.trim(),
        customRules: el.customRulesInput.value
      };
      saveJSON(SETTINGS_KEY, state.settings);
      el.settingsModal.classList.remove("open");
      appendMessage("system", "設定を保存しました。");
    };

    el.clearLogsBtn.onclick = () => {
      if (!window.confirm("改善ログをすべて削除します。よろしいですか？")) return;
      state.unknownLogs = [];
      saveJSON(LOGS_KEY, []);
      updateLogBadge();
    };
  }

  init();
})();
