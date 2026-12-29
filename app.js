const KEY_EXAM = 'ms_pwa_exam_v1';
const KEY_THEME = 'ms_pwa_theme_v1';
const KEY_CUSTOM_PROVAS = 'ms_pwa_custom_provas_v1';
const KEY_TENTATIVAS = 'ms_pwa_tentativas_v1';
const KEY_COMMENTS = 'ms_pwa_comments_v1';
const KEY_PREMIUM = 'ms_pwa_premium_v1';

let currentView = 'dashboard';
let examState = null;
let timerInterval = null;
let currentResult = null;
let currentReviewFilter = 'erradas';
let selectedCategoriaFilter = 'TODAS';

function getCategoriaProva(p) {
  const t = (p.titulo || '').toUpperCase();
  if (t.includes('EXAME DE ORDEM') || t.includes('OAB')) return 'OAB';
  if (t.includes('TJSP')) return 'TJSP';
  const match = (p.titulo || '').trim().match(/^([A-ZÀ-Ú]{2,12})\b/);
  if (match) return match[1];
  return p.banca || 'Outros Concursos';
}

function getCategoriaLabel(cat) {
  if (cat === 'OAB') return 'OAB — Exame de Ordem Unificado';
  if (cat === 'TJSP') return 'TJSP — Tribunal de Justiça de SP';
  return cat;
}

function setCategoriaFilter(cat) {
  selectedCategoriaFilter = cat;
  renderProvasAgrupadas(getAllProvas());
}

function renderProvasAgrupadas(provas) {
  const listaProvas = document.getElementById('lista-provas');
  if (!provas.length) {
    listaProvas.innerHTML = '<div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">Nenhuma prova cadastrada.</div>';
    return;
  }

  const groups = {};
  provas.forEach(p => {
    const cat = getCategoriaProva(p);
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(p);
  });

  const categorias = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
  if (selectedCategoriaFilter !== 'TODAS' && !groups[selectedCategoriaFilter]) {
    selectedCategoriaFilter = 'TODAS';
  }

  const pillsHtml = categorias.length > 1 ? `
    <div class="flex flex-wrap gap-2 mb-3">
      <button onclick="setCategoriaFilter('TODAS')" class="px-3 py-1.5 rounded-full text-xs font-semibold transition ${selectedCategoriaFilter === 'TODAS' ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
        Todas (${provas.length})
      </button>
      ${categorias.map(cat => `
        <button onclick="setCategoriaFilter('${escapeHtml(cat)}')" class="px-3 py-1.5 rounded-full text-xs font-semibold transition ${selectedCategoriaFilter === cat ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
          ${escapeHtml(cat)} (${groups[cat].length})
        </button>
      `).join('')}
    </div>
  ` : '';

  const visibleCats = selectedCategoriaFilter === 'TODAS' ? categorias : [selectedCategoriaFilter];

  const sectionsHtml = visibleCats.map(cat => {
    const items = groups[cat].slice().sort((a, b) =>
      a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true, sensitivity: 'base' })
    );
    return `
      <details open class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden mb-4">
        <summary class="px-4 py-3 bg-slate-100/80 dark:bg-slate-800/60 cursor-pointer flex items-center justify-between select-none">
          <span class="font-bold text-sm sm:text-base">${escapeHtml(getCategoriaLabel(cat))}</span>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">${items.length} ${items.length === 1 ? 'prova' : 'provas'}</span>
        </summary>
        <div class="divide-y divide-slate-200 dark:divide-slate-800">
          ${items.map(p => `
            <div class="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span class="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">${escapeHtml(p.banca)}</span>
                  <span>${p.ano}</span>
                  <span>•</span>
                  <span>${p.questoes.length} questões</span>
                </div>
                <h3 class="font-semibold text-sm sm:text-base">${escapeHtml(p.titulo)}</h3>
              </div>
              <button onclick="startProva(${p.id})" class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold">
                Iniciar
              </button>
            </div>
          `).join('')}
        </div>
      </details>
    `;
  }).join('');

  listaProvas.innerHTML = pillsHtml + sectionsHtml;
}

// --- Armazenamento Local (100% Offline) ---

function getCommentsMap() {
  try { return JSON.parse(localStorage.getItem(KEY_COMMENTS) || '{}'); } catch { return {}; }
}

function saveCommentLocal(questaoId, text) {
  const map = getCommentsMap();
  map[questaoId] = text;
  localStorage.setItem(KEY_COMMENTS, JSON.stringify(map));
}

function getAllProvas() {
  const base = Array.isArray(window.PRELOADED_PROVAS) ? window.PRELOADED_PROVAS : [];
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem(KEY_CUSTOM_PROVAS) || '[]'); } catch { custom = []; }
  const comments = getCommentsMap();
  const merged = [...custom, ...base];
  return merged.map(p => ({
    ...p,
    questoes: (p.questoes || []).map(q => ({
      ...q,
      comentario: comments[q.id] !== undefined ? comments[q.id] : (q.comentario || ''),
    })),
  }));
}

function getAllQuestoesFlat() {
  const list = [];
  getAllProvas().forEach(p => {
    p.questoes.forEach(q => list.push(q));
  });
  return list;
}

function getTentativas() {
  try { return JSON.parse(localStorage.getItem(KEY_TENTATIVAS) || '[]'); } catch { return []; }
}

function saveTentativas(list) {
  localStorage.setItem(KEY_TENTATIVAS, JSON.stringify(list));
}

// --- Tema & Utilitários ---

function initTheme() {
  const saved = localStorage.getItem(KEY_THEME) || 'dark';
  document.documentElement.classList.toggle('dark', saved === 'dark');
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem(KEY_THEME, isDark ? 'dark' : 'light');
}

function showToast(message, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = 'fixed bottom-5 right-5 left-5 sm:left-auto z-50 sm:max-w-sm px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-center sm:text-left ';
  el.className += type === 'error' ? 'bg-rose-600 text-white' : type === 'success' ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white';
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3200);
}

function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return [hrs, mins, secs].map(v => String(v).padStart(2, '0')).join(':');
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// --- Navegação ---

function navigate(view) {
  currentView = view;
  ['dashboard', 'simulado', 'resultado', 'gerenciar'].forEach(v => {
    document.getElementById(`view-${v}`).classList.toggle('hidden', v !== view);
  });
  if (view !== 'simulado' && timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  if (view === 'dashboard') loadDashboard();
  if (view === 'gerenciar') renderPremiumGate();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// --- Dashboard ---

function getWrongQuestionIds() {
  const tentativas = getTentativas(); // newest first
  const latest = {};
  for (const t of tentativas) {
    for (const item of (t.itens || [])) {
      if (latest[item.questao_id] === undefined) {
        latest[item.questao_id] = item.correta;
      }
    }
  }
  return Object.entries(latest).filter(([, ok]) => !ok).map(([id]) => Number(id));
}

function loadDashboard() {
  checkSavedExamBanner();
  const provas = getAllProvas();
  const tentativas = getTentativas();
  const wrongIds = getWrongQuestionIds();

  document.getElementById('stat-total-tentativas').textContent = tentativas.length;
  const mediaPct = tentativas.length
    ? (tentativas.reduce((acc, t) => acc + t.percentual, 0) / tentativas.length).toFixed(1)
    : '0';
  document.getElementById('stat-media-acertos').textContent = `${mediaPct}%`;
  document.getElementById('stat-total-erros').textContent = wrongIds.length;

  // Disciplinas disponíveis
  const discCounts = {};
  getAllQuestoesFlat().forEach(q => {
    discCounts[q.disciplina] = (discCounts[q.disciplina] || 0) + 1;
  });
  const sel = document.getElementById('select-disciplina-treino');
  sel.innerHTML = '<option value="TODAS">Todas as disciplinas</option>' +
    Object.keys(discCounts).sort().map(d =>
      `<option value="${escapeHtml(d)}">${escapeHtml(d)} (${discCounts[d]})</option>`
    ).join('');

  // Lista de provas agrupadas por seção e em ordem alfabética
  renderProvasAgrupadas(provas);

  // Gráfico por disciplina
  const discStats = {};
  tentativas.forEach(t => {
    (t.itens || []).forEach(it => {
      if (!discStats[it.disciplina]) discStats[it.disciplina] = { total: 0, acertos: 0 };
      discStats[it.disciplina].total += 1;
      if (it.correta) discStats[it.disciplina].acertos += 1;
    });
  });
  const graf = document.getElementById('grafico-disciplinas');
  const discKeys = Object.keys(discStats).sort();
  if (!discKeys.length) {
    graf.innerHTML = '<p class="text-sm text-slate-500 dark:text-slate-400">Faça seu primeiro simulado para ver o gráfico por disciplina.</p>';
  } else {
    graf.innerHTML = discKeys.map(d => {
      const { total, acertos } = discStats[d];
      const pct = Math.round((acertos / total) * 1000) / 10;
      const barColor = pct >= 70 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
      return `
        <div>
          <div class="flex justify-between text-xs mb-1">
            <span class="font-medium truncate pr-2">${escapeHtml(d)}</span>
            <span class="text-slate-500 dark:text-slate-400">${acertos}/${total} (${pct}%)</span>
          </div>
          <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div class="${barColor} h-full rounded-full" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Histórico
  const hist = document.getElementById('lista-historico');
  if (!tentativas.length) {
    hist.innerHTML = '<p class="p-4 text-sm text-slate-500 dark:text-slate-400">Nenhum simulado concluído ainda.</p>';
  } else {
    hist.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-xs sm:text-sm text-left">
          <thead class="bg-slate-100 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500 dark:text-slate-400">
            <tr>
              <th class="px-3 py-2.5">Simulado</th>
              <th class="px-3 py-2.5">Nota</th>
              <th class="px-3 py-2.5">Status</th>
              <th class="px-3 py-2.5 text-right">Ação</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
            ${tentativas.slice(0, 15).map(t => `
              <tr>
                <td class="px-3 py-2.5 font-medium">${escapeHtml(t.prova_titulo)}</td>
                <td class="px-3 py-2.5">${t.total_acertos}/${t.total_questoes} (${t.percentual}%)</td>
                <td class="px-3 py-2.5">
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${t.aprovado ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'}">
                    ${t.aprovado ? 'APROVADO' : 'REPROVADO'}
                  </span>
                </td>
                <td class="px-3 py-2.5 text-right">
                  <button onclick="openTentativa(${t.id})" class="text-indigo-600 dark:text-indigo-400 font-semibold">Revisar</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
}

function checkSavedExamBanner() {
  const saved = localStorage.getItem(KEY_EXAM);
  const banner = document.getElementById('resume-banner');
  if (!saved) return banner.classList.add('hidden');
  try {
    const parsed = JSON.parse(saved);
    const answered = Object.values(parsed.respostas || {}).filter(r => r.alternativa).length;
    document.getElementById('resume-banner-sub').textContent =
      `${parsed.titulo} — ${answered}/${parsed.questoes.length} respondidas • Restam ${formatTime(parsed.remainingSec)}`;
    banner.classList.remove('hidden');
  } catch {
    localStorage.removeItem(KEY_EXAM);
    banner.classList.add('hidden');
  }
}

function resumeSavedExam() {
  const saved = localStorage.getItem(KEY_EXAM);
  if (!saved) return;
  examState = JSON.parse(saved);
  examState.paused = false;
  enterSimuladoView();
}

function discardSavedExam() {
  localStorage.removeItem(KEY_EXAM);
  checkSavedExamBanner();
  showToast('Progresso descartado.');
}

function clearHistorico() {
  if (!confirm('Limpar todo o histórico de tentativas e zerar estatísticas neste aparelho?')) return;
  localStorage.removeItem(KEY_TENTATIVAS);
  showToast('Histórico limpo!', 'success');
  loadDashboard();
}

// --- Simulado ---

function startProva(provaId) {
  const prova = getAllProvas().find(p => p.id === provaId);
  if (!prova || !prova.questoes.length) return showToast('Prova sem questões.', 'error');
  initExamState({
    provaId: prova.id,
    titulo: prova.titulo,
    modo: 'prova_completa',
    duracaoMinutos: prova.duracao_minutos || 300,
    questoes: prova.questoes,
  });
}

function startTreinoDisciplina() {
  const disc = document.getElementById('select-disciplina-treino').value;
  const all = getAllQuestoesFlat();
  const filtered = disc === 'TODAS' ? all : all.filter(q => q.disciplina === disc);
  if (!filtered.length) return showToast('Nenhuma questão encontrada.', 'error');
  initExamState({
    provaId: null,
    titulo: disc === 'TODAS' ? 'Treino Geral' : `Treino: ${disc}`,
    modo: 'treino_disciplina',
    duracaoMinutos: Math.max(15, filtered.length * 4),
    questoes: filtered,
  });
}

function startRefazerErros() {
  const wrongIds = new Set(getWrongQuestionIds());
  const filtered = getAllQuestoesFlat().filter(q => wrongIds.has(q.id));
  if (!filtered.length) return showToast('Você ainda não tem questões erradas!', 'info');
  initExamState({
    provaId: null,
    titulo: 'Refazer Questões que Errei',
    modo: 'refazer_erros',
    duracaoMinutos: Math.max(15, filtered.length * 4),
    questoes: filtered,
  });
}

function initExamState({ provaId, titulo, modo, duracaoMinutos, questoes }) {
  const totalSec = duracaoMinutos * 60;
  examState = {
    provaId, titulo, modo, questoes,
    currentIndex: 0,
    respostas: {},
    dataInicio: new Date().toISOString(),
    totalDurationSec: totalSec,
    remainingSec: totalSec,
    elapsedSec: 0,
    paused: false,
  };
  persistExamState();
  enterSimuladoView();
}

function persistExamState() {
  if (examState) localStorage.setItem(KEY_EXAM, JSON.stringify(examState));
}

function enterSimuladoView() {
  navigate('simulado');
  document.getElementById('sim-titulo').textContent = examState.titulo;
  document.getElementById('sim-modo-badge').textContent =
    examState.modo === 'prova_completa' ? 'Prova Completa' : examState.modo === 'refazer_erros' ? 'Refazer Erros' : 'Treino';
  renderCurrentQuestion();
  renderSidebarGrid();
  startTimer();
}

function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    if (!examState || examState.paused) return;
    examState.elapsedSec += 1;
    if (examState.remainingSec > 0) examState.remainingSec -= 1;
    updateTimerDisplay();
    if (examState.elapsedSec % 5 === 0) persistExamState();
  }, 1000);
}

function updateTimerDisplay() {
  const el = document.getElementById('sim-timer');
  el.textContent = formatTime(examState.remainingSec);
  el.classList.toggle('text-rose-500', examState.remainingSec <= 600);
  document.getElementById('btn-pause-timer').textContent = examState.paused ? 'Retomar' : 'Pausar';
}

function toggleTimerPause() {
  if (!examState) return;
  examState.paused = !examState.paused;
  updateTimerDisplay();
  persistExamState();
}

function renderCurrentQuestion() {
  const q = examState.questoes[examState.currentIndex];
  const resp = examState.respostas[q.id] || { alternativa: null, revisao: false };

  document.getElementById('q-numero-badge').textContent = `Questão ${q.numero}`;
  document.getElementById('q-disciplina-badge').textContent = q.disciplina;
  document.getElementById('q-enunciado').textContent = q.enunciado;

  const btnRev = document.getElementById('btn-marcar-revisao');
  btnRev.className = resp.revisao
    ? 'px-3 py-1.5 rounded-lg border text-xs font-semibold bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300'
    : 'px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold';
  btnRev.textContent = resp.revisao ? '🚩 Em revisão' : '🚩 Revisão';

  const alts = [
    { key: 'A', text: q.alternativa_a },
    { key: 'B', text: q.alternativa_b },
    { key: 'C', text: q.alternativa_c },
    { key: 'D', text: q.alternativa_d },
  ];
  if (q.alternativa_e && q.alternativa_e.trim()) alts.push({ key: 'E', text: q.alternativa_e });

  document.getElementById('q-alternativas').innerHTML = alts.map(a => {
    const selected = resp.alternativa === a.key;
    const cls = selected
      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 ring-1 ring-indigo-500'
      : 'border-slate-200 dark:border-slate-800';
    return `
      <button onclick="selectAlternativa('${a.key}')" class="w-full text-left p-3.5 sm:p-4 rounded-xl border ${cls} flex items-start gap-3 transition">
        <span class="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold ${selected ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">${a.key}</span>
        <span class="text-sm sm:text-base leading-relaxed">${escapeHtml(a.text)}</span>
      </button>
    `;
  }).join('');
}

function selectAlternativa(letra) {
  const q = examState.questoes[examState.currentIndex];
  const prev = examState.respostas[q.id] || { alternativa: null, revisao: false };
  examState.respostas[q.id] = { ...prev, alternativa: letra };
  persistExamState();
  renderCurrentQuestion();
  renderSidebarGrid();
}

function toggleRevisao() {
  const q = examState.questoes[examState.currentIndex];
  const prev = examState.respostas[q.id] || { alternativa: null, revisao: false };
  examState.respostas[q.id] = { ...prev, revisao: !prev.revisao };
  persistExamState();
  renderCurrentQuestion();
  renderSidebarGrid();
}

function goToQuestion(idx) {
  if (idx < 0 || idx >= examState.questoes.length) return;
  examState.currentIndex = idx;
  renderCurrentQuestion();
  renderSidebarGrid();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function nextQuestion() { if (examState.currentIndex < examState.questoes.length - 1) goToQuestion(examState.currentIndex + 1); }
function prevQuestion() { if (examState.currentIndex > 0) goToQuestion(examState.currentIndex - 1); }

function renderSidebarGrid() {
  let answeredCount = 0;
  document.getElementById('sim-grid-questoes').innerHTML = examState.questoes.map((q, idx) => {
    const r = examState.respostas[q.id];
    const hasAnswer = r && r.alternativa;
    const isReview = r && r.revisao;
    if (hasAnswer) answeredCount++;
    let bg = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
    if (isReview) bg = 'bg-amber-500 text-white';
    else if (hasAnswer) bg = 'bg-emerald-600 text-white';
    const ring = idx === examState.currentIndex ? 'ring-2 ring-indigo-500' : '';
    return `<button onclick="goToQuestion(${idx})" class="h-8 rounded-lg text-xs font-bold ${bg} ${ring}">${q.numero}</button>`;
  }).join('');
  document.getElementById('sim-progresso-texto').textContent = `${answeredCount}/${examState.questoes.length}`;
}

function confirmFinishExam() {
  const total = examState.questoes.length;
  const answered = Object.values(examState.respostas).filter(r => r.alternativa).length;
  const blank = total - answered;
  document.getElementById('modal-finish-text').textContent =
    blank > 0
      ? `Você respondeu ${answered} de ${total} questões (${blank} em branco). Finalizar agora?`
      : `Você respondeu todas as ${total} questões! Finalizar e ver sua nota?`;
  document.getElementById('modal-finish').classList.remove('hidden');
}

function closeFinishModal() { document.getElementById('modal-finish').classList.add('hidden'); }

function submitExam() {
  closeFinishModal();
  const discMap = {};
  let totalAcertos = 0;
  const itens = examState.questoes.map(q => {
    const r = examState.respostas[q.id] || {};
    const marcada = r.alternativa || null;
    const correta = q.gabarito === '*' ? true : (marcada === q.gabarito);
    if (correta) totalAcertos += 1;
    if (!discMap[q.disciplina]) discMap[q.disciplina] = { total: 0, acertos: 0 };
    discMap[q.disciplina].total += 1;
    if (correta) discMap[q.disciplina].acertos += 1;
    return {
      questao_id: q.id,
      numero: q.numero,
      disciplina: q.disciplina,
      enunciado: q.enunciado,
      alternativa_a: q.alternativa_a,
      alternativa_b: q.alternativa_b,
      alternativa_c: q.alternativa_c,
      alternativa_d: q.alternativa_d,
      alternativa_e: q.alternativa_e || '',
      gabarito: q.gabarito,
      comentario: q.comentario || '',
      alternativa_marcada: marcada,
      correta,
      marcada_para_revisao: Boolean(r.revisao),
    };
  });

  const totalQuestoes = itens.length;
  const percentual = totalQuestoes ? Math.round((totalAcertos / totalQuestoes) * 1000) / 10 : 0;
  const breakdown = Object.keys(discMap).sort().map(d => ({
    disciplina: d,
    total: discMap[d].total,
    acertos: discMap[d].acertos,
    percentual: Math.round((discMap[d].acertos / discMap[d].total) * 1000) / 10,
  }));

  const tentativa = {
    id: Date.now(),
    prova_id: examState.provaId,
    prova_titulo: examState.titulo,
    modo: examState.modo,
    data_fim: new Date().toISOString(),
    tempo_gasto_segundos: examState.elapsedSec,
    total_questoes: totalQuestoes,
    total_acertos: totalAcertos,
    percentual,
    aprovado: percentual >= 50,
    breakdown_disciplinas: breakdown,
    itens,
  };

  const list = getTentativas();
  list.unshift(tentativa);
  saveTentativas(list);
  localStorage.removeItem(KEY_EXAM);
  examState = null;
  showResult(tentativa);
}

// --- Resultado & Revisão ---

function openTentativa(id) {
  const t = getTentativas().find(x => x.id === id);
  if (t) showResult(t);
}

function showResult(result) {
  currentResult = result;
  navigate('resultado');

  const banner = document.getElementById('res-banner');
  const badge = document.getElementById('res-status-badge');
  if (result.aprovado) {
    banner.className = 'p-5 sm:p-6 rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 flex flex-wrap items-center justify-between gap-4';
    badge.className = 'px-4 py-2 rounded-xl text-sm sm:text-lg font-bold bg-emerald-600 text-white';
    badge.textContent = 'APROVADO (≥ 50%)';
  } else {
    banner.className = 'p-5 sm:p-6 rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 flex flex-wrap items-center justify-between gap-4';
    badge.className = 'px-4 py-2 rounded-xl text-sm sm:text-lg font-bold bg-rose-600 text-white';
    badge.textContent = 'REPROVADO (< 50%)';
  }

  document.getElementById('res-prova-titulo').textContent = result.prova_titulo;
  document.getElementById('res-nota-destaque').textContent = `${result.total_acertos}/${result.total_questoes} — ${result.percentual}%`;
  document.getElementById('res-tempo-gasto').textContent = `Tempo gasto: ${formatTime(result.tempo_gasto_segundos)}`;

  document.getElementById('res-breakdown').innerHTML = result.breakdown_disciplinas.map(d => {
    const color = d.percentual >= 70 ? 'bg-emerald-500' : d.percentual >= 50 ? 'bg-amber-500' : 'bg-rose-500';
    return `
      <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
        <div class="flex justify-between text-xs font-medium mb-1.5">
          <span>${escapeHtml(d.disciplina)}</span>
          <span>${d.acertos}/${d.total} (${d.percentual}%)</span>
        </div>
        <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div class="${color} h-full rounded-full" style="width: ${d.percentual}%"></div>
        </div>
      </div>
    `;
  }).join('');

  filterReview('erradas');
}

function filterReview(mode) {
  currentReviewFilter = mode;
  ['erradas', 'todas', 'revisao'].forEach(m => {
    document.getElementById(`tab-${m}`).className = m === mode
      ? 'px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-indigo-600 text-white'
      : 'px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-200 dark:bg-slate-800';
  });

  let itens = currentResult.itens;
  if (mode === 'erradas') itens = itens.filter(i => !i.correta);
  if (mode === 'revisao') itens = itens.filter(i => i.marcada_para_revisao);

  const comments = getCommentsMap();
  const container = document.getElementById('res-lista-questoes');
  if (!itens.length) {
    container.innerHTML = '<div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">Nenhuma questão neste filtro.</div>';
    return;
  }

  container.innerHTML = itens.map(item => {
    const commentText = comments[item.questao_id] !== undefined ? comments[item.questao_id] : (item.comentario || '');
    const letters = ['A', 'B', 'C', 'D', ...(item.alternativa_e && item.alternativa_e.trim() ? ['E'] : [])];
    return `
      <div class="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border ${item.correta ? 'border-emerald-500/40' : 'border-rose-500/40'} space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-xs font-bold">Q${item.numero}</span>
            <span class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(item.disciplina)}</span>
          </div>
          <div class="flex items-center gap-1.5 text-xs font-semibold">
            <span class="px-2 py-1 rounded ${item.correta ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'}">
              Marcada: ${item.alternativa_marcada || 'Branco'}
            </span>
            <span class="px-2 py-1 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
              Gabarito: ${item.gabarito === '*' ? 'Anulada (*)' : item.gabarito}
            </span>
          </div>
        </div>
        <p class="question-text text-sm">${escapeHtml(item.enunciado)}</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          ${letters.map(l => {
            const txt = item['alternativa_' + l.toLowerCase()];
            const isGab = item.gabarito === l;
            const isUser = item.alternativa_marcada === l;
            let cls = 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800';
            if (isGab) cls = 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200';
            else if (isUser && !isGab) cls = 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-200';
            return `<div class="p-2.5 rounded-lg border ${cls}"><strong>${l})</strong> ${escapeHtml(txt)}</div>`;
          }).join('')}
        </div>
        <div class="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <textarea id="comment-${item.questao_id}" rows="2" class="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs">${escapeHtml(commentText)}</textarea>
          <button onclick="saveReviewComment(${item.questao_id})" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold">Salvar Comentário</button>
        </div>
      </div>
    `;
  }).join('');
}

function saveReviewComment(questaoId) {
  const val = document.getElementById(`comment-${questaoId}`).value;
  saveCommentLocal(questaoId, val);
  showToast('Comentário salvo no aparelho!', 'success');
}

// --- Sistema Premium (Mercado Pago + Supabase) ---

function getPremiumState() {
  try { return JSON.parse(localStorage.getItem(KEY_PREMIUM) || 'null'); } catch { return null; }
}

function isPro() {
  const st = getPremiumState();
  return Boolean(st && st.ativo && st.plano === 'pro');
}

function renderPremiumGate() {
  const cfg = window.PREMIUM_CONFIG || {};
  const precoEl = document.getElementById('premium-preco-label');
  if (precoEl && cfg.PRECO_EXIBICAO) precoEl.textContent = cfg.PRECO_EXIBICAO;

  const active = isPro();
  const paywall = document.getElementById('premium-paywall');
  const unlocked = document.getElementById('premium-unlocked');
  const badge = document.getElementById('nav-pro-badge');

  if (paywall) paywall.classList.toggle('hidden', active);
  if (unlocked) unlocked.classList.toggle('hidden', !active);
  if (badge) {
    badge.textContent = active ? 'PRO ✓' : 'PRO';
    badge.className = active
      ? 'px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
      : 'px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-600 dark:text-amber-300';
  }
  if (active) {
    const st = getPremiumState();
    const emailEl = document.getElementById('premium-user-email');
    if (emailEl && st?.email) emailEl.textContent = st.email;
  }
}

function openCheckoutMercadoPago() {
  const url = (window.PREMIUM_CONFIG && window.PREMIUM_CONFIG.MERCADO_PAGO_CHECKOUT_URL || '').trim();
  if (!url) {
    return showToast('Link do Mercado Pago ainda não configurado em config_premium.js.', 'info');
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function handleActivatePremium(e) {
  e.preventDefault();
  const email = document.getElementById('input-premium-email').value.trim().toLowerCase();
  if (!email) return;

  const cfg = window.PREMIUM_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    return showToast('Configure SUPABASE_URL e SUPABASE_ANON_KEY em config_premium.js.', 'error');
  }

  const btn = document.getElementById('btn-ativar-pro');
  btn.disabled = true;
  btn.textContent = 'Verificando...';

  try {
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/rpc/verificar_licenca`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ p_email: email }),
    });
    if (!res.ok) throw new Error('Falha na consulta');
    const data = await res.json();
    if (data && data.ativo) {
      localStorage.setItem(KEY_PREMIUM, JSON.stringify({
        ativo: true,
        plano: data.plano || 'pro',
        email: data.email || email,
        verificado_em: new Date().toISOString(),
      }));
      showToast('Plano Pro ativado com sucesso!', 'success');
      renderPremiumGate();
    } else {
      showToast('Nenhuma licença ativa encontrada para este e-mail. Aguarde alguns segundos após o pagamento e tente novamente.', 'error');
    }
  } catch {
    showToast('Sem conexão para validar a licença. Conecte-se à internet para ativar.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Ativar Pro';
  }
}

// --- Importar JSON no PWA ---

function handleImportJson(e) {
  e.preventDefault();
  if (!isPro()) return showToast('Recurso exclusivo do Plano Pro.', 'error');
  const input = document.getElementById('file-json');
  if (!input.files.length) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data.titulo || !Array.isArray(data.questoes) || !data.questoes.length) {
        return showToast('JSON inválido: precisa ter titulo e questoes.', 'error');
      }
      const provaId = Date.now();
      const novaProva = {
        id: provaId,
        titulo: data.titulo,
        banca: data.banca || 'FGV',
        ano: data.ano || new Date().getFullYear(),
        duracao_minutos: data.duracao_minutos || 300,
        questoes: data.questoes.map((q, idx) => ({
          id: provaId + idx + 1,
          prova_id: provaId,
          numero: q.numero || idx + 1,
          disciplina: q.disciplina || 'Geral',
          enunciado: q.enunciado || '',
          alternativa_a: q.alternativa_a || '',
          alternativa_b: q.alternativa_b || '',
          alternativa_c: q.alternativa_c || '',
          alternativa_d: q.alternativa_d || '',
          alternativa_e: q.alternativa_e || '',
          gabarito: String(q.gabarito || '').trim().toUpperCase(),
          comentario: q.comentario || '',
        })),
      };
      let custom = [];
      try { custom = JSON.parse(localStorage.getItem(KEY_CUSTOM_PROVAS) || '[]'); } catch { custom = []; }
      custom.unshift(novaProva);
      localStorage.setItem(KEY_CUSTOM_PROVAS, JSON.stringify(custom));
      input.value = '';
      showToast(`Importado: ${novaProva.titulo} (${novaProva.questoes.length} questões)!`, 'success');
      navigate('dashboard');
    } catch {
      showToast('Erro ao ler arquivo JSON.', 'error');
    }
  };
  reader.readAsText(input.files[0]);
}

initTheme();
renderPremiumGate();
loadDashboard();
