const KEY_EXAM = 'ms_pwa_exam_v1';
const KEY_THEME = 'ms_pwa_theme_v1';
const KEY_CUSTOM_PROVAS = 'ms_pwa_custom_provas_v1';
const KEY_TENTATIVAS = 'ms_pwa_tentativas_v1';
const KEY_COMMENTS = 'ms_pwa_comments_v1';
const KEY_PREMIUM = 'ms_pwa_premium_v1';
const KEY_FONT_SIZE = 'ms_pwa_font_size_v1';

let currentView = 'dashboard';
let examState = null;
let timerInterval = null;
let lastTickAt = null;
let toastTimer = null;
let isSubmitting = false;
let zenTimer = false;
let sidebarFilter = 'todas';
let fontSizePx = Number(localStorage.getItem(KEY_FONT_SIZE) || 16);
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
  if (toastTimer) clearTimeout(toastTimer);
  el.textContent = message;
  el.className = 'fixed bottom-5 right-5 left-5 sm:left-auto z-50 sm:max-w-sm px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-center sm:text-left ';
  el.className += type === 'error' ? 'bg-rose-600 text-white' : type === 'success' ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white';
  el.classList.remove('hidden');
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return [hrs, mins, secs].map(v => String(v).padStart(2, '0')).join(':');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function changeFontSize(delta) {
  fontSizePx = Math.min(22, Math.max(13, fontSizePx + delta * 1.5));
  localStorage.setItem(KEY_FONT_SIZE, String(fontSizePx));
  applyFontSize();
}

function applyFontSize() {
  const en = document.getElementById('q-enunciado');
  const alts = document.getElementById('q-alternativas');
  if (en) en.style.fontSize = `${fontSizePx}px`;
  if (alts) alts.style.fontSize = `${Math.max(13, fontSizePx - 1)}px`;
}

function toggleZenTimer() {
  zenTimer = !zenTimer;
  const el = document.getElementById('sim-timer');
  if (el) el.classList.toggle('hidden', zenTimer);
  const btn = document.getElementById('btn-zen-timer');
  if (btn) btn.textContent = zenTimer ? '🙈' : '👁️';
}

function setSidebarFilter(mode) {
  sidebarFilter = mode;
  ['todas', 'branco', 'revisao', 'duvida'].forEach(m => {
    const btn = document.getElementById(`sf-${m}`);
    if (btn) {
      btn.className = m === mode
        ? 'px-2 py-1 rounded text-[11px] font-semibold bg-indigo-600 text-white'
        : 'px-2 py-1 rounded text-[11px] font-semibold bg-slate-200 dark:bg-slate-800';
    }
  });
  renderSidebarGrid();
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

  // Foco da Semana (3 disciplinas com pior desempenho)
  renderFocoSemana(discStats);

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
              <th class="px-3 py-2.5 text-right">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
            ${tentativas.slice(0, 20).map(t => `
              <tr>
                <td class="px-3 py-2.5 font-medium">${escapeHtml(t.prova_titulo)}</td>
                <td class="px-3 py-2.5">${t.total_acertos}/${t.total_questoes} (${t.percentual}%)</td>
                <td class="px-3 py-2.5">
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${t.aprovado ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'}">
                    ${t.aprovado ? 'APROVADO' : 'REPROVADO'}
                  </span>
                </td>
                <td class="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                  <button onclick="openTentativa(${t.id})" class="text-indigo-600 dark:text-indigo-400 font-semibold">Revisar</button>
                  <button onclick="deleteTentativa(${t.id})" title="Excluir tentativa" class="text-rose-500 hover:text-rose-600 font-semibold">✕</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
}

function renderFocoSemana(discStats) {
  const box = document.getElementById('box-foco-semana');
  const list = document.getElementById('foco-semana-lista');
  if (!box || !list) return;
  const arr = Object.entries(discStats)
    .map(([disc, st]) => ({ disc, total: st.total, acertos: st.acertos, pct: Math.round((st.acertos / st.total) * 1000) / 10 }))
    .sort((a, b) => a.pct - b.pct || b.total - a.total)
    .slice(0, 3);
  if (!arr.length) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  list.innerHTML = arr.map(d => `
    <div class="flex items-center justify-between gap-2 text-xs bg-white/70 dark:bg-slate-900/70 px-3 py-2 rounded-lg">
      <div class="min-w-0">
        <p class="font-semibold truncate">${escapeHtml(d.disc)}</p>
        <p class="text-slate-500 dark:text-slate-400">${d.acertos}/${d.total} acertos (${d.pct}%)</p>
      </div>
      <button onclick="startTreinoRapidoDisciplina('${escapeHtml(d.disc)}')" class="shrink-0 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold">
        Treinar
      </button>
    </div>
  `).join('');
}

function startTreinoRapidoDisciplina(disc) {
  const sel = document.getElementById('select-disciplina-treino');
  if (sel) sel.value = disc;
  startTreinoDisciplina();
}

function deleteTentativa(id) {
  if (!confirm('Excluir esta tentativa do histórico?')) return;
  const list = getTentativas().filter(t => t.id !== id);
  saveTentativas(list);
  showToast('Tentativa excluída.');
  loadDashboard();
}

function exportBackup() {
  const payload = {
    app: 'Meu Simulado',
    version: 1,
    exported_at: new Date().toISOString(),
    tentativas: getTentativas(),
    comentarios: getCommentsMap(),
    provas_custom: getCustomProvas(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `meu_simulado_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup baixado com sucesso!');
}

function importBackup(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data !== 'object') throw new Error('Arquivo inválido.');
      if (Array.isArray(data.tentativas)) saveTentativas(data.tentativas);
      if (data.comentarios && typeof data.comentarios === 'object') {
        localStorage.setItem(KEY_COMMENTS, JSON.stringify(data.comentarios));
      }
      if (Array.isArray(data.provas_custom)) saveCustomProvas(data.provas_custom);
      showToast('Backup restaurado com sucesso!');
      loadDashboard();
    } catch (err) {
      showToast('Erro ao restaurar backup: arquivo JSON inválido.', 'error');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsText(file);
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

function getNotaCorteProva(titulo) {
  const t = (titulo || '').toUpperCase();
  if (t.includes('EXAME DE ORDEM') || t.includes('OAB')) return 50;
  if (t.includes('TJSP')) return 70;
  return 50;
}

function startProva(provaId) {
  const prova = getAllProvas().find(p => p.id === provaId);
  if (!prova || !prova.questoes.length) return showToast('Prova sem questões.', 'error');
  const modoEstudo = Boolean(document.getElementById('toggle-modo-estudo')?.checked);
  initExamState({
    provaId: prova.id,
    titulo: prova.titulo,
    modo: 'prova_completa',
    modoEstudo,
    notaCorte: getNotaCorteProva(prova.titulo),
    duracaoMinutos: prova.duracao_minutos || 300,
    questoes: prova.questoes,
  });
}

function shuffleArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getAnsweredQuestionIds() {
  const ids = new Set();
  getTentativas().forEach(t => (t.itens || []).forEach(it => {
    if (it.alternativa_marcada) ids.add(it.questao_id);
  }));
  return ids;
}

function getWrongErrorCounts() {
  const counts = {};
  getTentativas().forEach(t => (t.itens || []).forEach(it => {
    if (!it.correta) counts[it.questao_id] = (counts[it.questao_id] || 0) + 1;
  }));
  return counts;
}

function startTreinoDisciplina() {
  const disc = document.getElementById('select-disciplina-treino').value;
  const qtd = document.getElementById('select-qtd-treino')?.value || 'TODAS';
  const filtro = document.getElementById('select-filtro-treino')?.value || 'TODAS';
  const embaralhar = Boolean(document.getElementById('toggle-embaralhar-treino')?.checked);

  let filtered = getAllQuestoesFlat();
  if (disc !== 'TODAS') filtered = filtered.filter(q => q.disciplina === disc);
  if (filtro === 'INEDITAS') {
    const answered = getAnsweredQuestionIds();
    filtered = filtered.filter(q => !answered.has(q.id));
  } else if (filtro === 'COMENTADAS') {
    const comments = getCommentsMap();
    filtered = filtered.filter(q => (q.comentario && q.comentario.trim()) || (comments[q.id] && comments[q.id].trim()));
  }

  if (!filtered.length) return showToast('Nenhuma questão encontrada com esses filtros.', 'error');
  if (embaralhar) filtered = shuffleArray(filtered);
  if (qtd !== 'TODAS') filtered = filtered.slice(0, Number(qtd));

  const modoEstudo = Boolean(document.getElementById('toggle-modo-estudo')?.checked);
  initExamState({
    provaId: null,
    titulo: disc === 'TODAS' ? `Treino Geral (${filtered.length}q)` : `Treino: ${disc} (${filtered.length}q)`,
    modo: 'treino_disciplina',
    modoEstudo,
    notaCorte: 50,
    duracaoMinutos: Math.max(15, filtered.length * 4),
    questoes: filtered,
  });
}

function startRefazerErros() {
  const wrongIds = new Set(getWrongQuestionIds());
  const errCounts = getWrongErrorCounts();
  // Prioridade SRS: questões erradas mais vezes aparecem primeiro
  const filtered = getAllQuestoesFlat()
    .filter(q => wrongIds.has(q.id))
    .sort((a, b) => (errCounts[b.id] || 0) - (errCounts[a.id] || 0));
  if (!filtered.length) return showToast('Você ainda não tem questões erradas!', 'info');
  const modoEstudo = Boolean(document.getElementById('toggle-modo-estudo')?.checked);
  initExamState({
    provaId: null,
    titulo: 'Refazer Erros (Prioridade SRS)',
    modo: 'refazer_erros',
    modoEstudo,
    notaCorte: 50,
    duracaoMinutos: Math.max(15, filtered.length * 4),
    questoes: filtered,
  });
}

function initExamState({ provaId, titulo, modo, modoEstudo = false, notaCorte = 50, duracaoMinutos, questoes }) {
  if (localStorage.getItem(KEY_EXAM)) {
    if (!confirm('Já existe um simulado em andamento salvo neste aparelho. Deseja substituí-lo por este novo?')) {
      return;
    }
  }
  const totalSec = duracaoMinutos * 60;
  examState = {
    provaId, titulo, modo, modoEstudo, notaCorte, questoes,
    currentIndex: 0,
    respostas: {},
    dataInicio: new Date().toISOString(),
    totalDurationSec: totalSec,
    remainingSec: totalSec,
    elapsedSec: 0,
    paused: false,
    timeUpAlerted: false,
  };
  sidebarFilter = 'todas';
  persistExamState();
  enterSimuladoView();
}

function persistExamState() {
  if (examState) localStorage.setItem(KEY_EXAM, JSON.stringify(examState));
}

function enterSimuladoView() {
  navigate('simulado');
  document.getElementById('sim-titulo').textContent = examState.titulo;
  const baseModo = examState.modo === 'prova_completa' ? 'Prova Completa' : examState.modo === 'refazer_erros' ? 'Refazer Erros' : 'Treino';
  document.getElementById('sim-modo-badge').textContent = examState.modoEstudo ? `${baseModo} • Modo Estudo` : baseModo;
  setSidebarFilter('todas');
  renderCurrentQuestion();
  applyFontSize();
  startTimer();
}

function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  lastTickAt = Date.now();
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    if (!examState || examState.paused) {
      lastTickAt = Date.now();
      return;
    }
    const now = Date.now();
    const delta = Math.floor((now - lastTickAt) / 1000);
    if (delta <= 0) return;
    lastTickAt += delta * 1000;
    examState.elapsedSec += delta;
    examState.remainingSec = Math.max(0, examState.remainingSec - delta);
    if (!examState.tempos) examState.tempos = {};
    const curQ = examState.questoes[examState.currentIndex];
    if (curQ) examState.tempos[curQ.id] = (examState.tempos[curQ.id] || 0) + delta;
    updateTimerDisplay();
    if (examState.remainingSec === 0 && !examState.timeUpAlerted) {
      examState.timeUpAlerted = true;
      showToast('⏰ Tempo esgotado! Você pode finalizar ou continuar revisando.', 'error');
    }
    if (examState.elapsedSec % 5 === 0) persistExamState();
  }, 500);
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
  const resp = examState.respostas[q.id] || { alternativa: null, revisao: false, riscadas: [] };
  const riscadas = Array.isArray(resp.riscadas) ? resp.riscadas : [];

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

  const showFeedback = Boolean(examState.modoEstudo && resp.alternativa);

  document.getElementById('q-alternativas').innerHTML = alts.map(a => {
    const selected = resp.alternativa === a.key;
    const isRiscada = riscadas.includes(a.key);
    let cls = 'border-slate-200 dark:border-slate-800';
    if (showFeedback) {
      if (q.gabarito === a.key || q.gabarito === '*') {
        cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 ring-1 ring-emerald-500';
      } else if (selected) {
        cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 ring-1 ring-rose-500';
      }
    } else if (selected) {
      cls = 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 ring-1 ring-indigo-500';
    }

    return `
      <button
        onclick="selectAlternativa('${a.key}')"
        oncontextmenu="event.preventDefault(); toggleRiscarAlternativa('${a.key}');"
        ontouchstart="startLongPressRiscar('${a.key}')"
        ontouchend="cancelLongPressRiscar()"
        ontouchmove="cancelLongPressRiscar()"
        title="Clique para marcar • Botão direito (ou segurar) para riscar"
        class="w-full text-left p-3.5 sm:p-4 rounded-xl border ${cls} flex items-start gap-3 transition select-none ${isRiscada ? 'opacity-45 line-through' : ''}">
        <span class="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold ${selected ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">${a.key}</span>
        <span class="leading-relaxed">${escapeHtml(a.text)}</span>
      </button>
    `;
  }).join('');

  // Feedback imediato no Modo Estudo
  const fbEl = document.getElementById('q-estudo-feedback');
  if (showFeedback) {
    const correta = q.gabarito === '*' || resp.alternativa === q.gabarito;
    fbEl.className = `mt-4 p-4 rounded-xl border text-sm space-y-1.5 ${
      correta
        ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
        : 'border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
    }`;
    fbEl.innerHTML = `
      <p class="font-bold">${correta ? '✓ Resposta correta!' : `✗ Incorreta — Gabarito: ${q.gabarito === '*' ? 'Anulada (*)' : q.gabarito}`}</p>
      ${q.comentario ? `<p class="text-xs sm:text-sm opacity-90">${escapeHtml(q.comentario)}</p>` : '<p class="text-xs opacity-70">Sem comentário cadastrado para esta questão.</p>'}
    `;
    fbEl.classList.remove('hidden');
  } else {
    fbEl.classList.add('hidden');
  }

  // Botões de confiança
  const conf = resp.confianca || null;
  ['certeza', 'duvida', 'chute'].forEach(c => {
    const btn = document.getElementById(`conf-${c}`);
    if (!btn) return;
    if (conf === c) {
      const activeCls = c === 'certeza'
        ? 'bg-emerald-600 text-white border-emerald-600'
        : c === 'duvida'
          ? 'bg-amber-500 text-white border-amber-500'
          : 'bg-purple-600 text-white border-purple-600';
      btn.className = `px-2.5 py-1 rounded-lg border font-semibold ${activeCls}`;
    } else {
      btn.className = 'px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-medium';
    }
  });

  applyFontSize();
}

function setConfianca(nivel) {
  const q = examState.questoes[examState.currentIndex];
  const prev = examState.respostas[q.id] || { alternativa: null, revisao: false, riscadas: [] };
  examState.respostas[q.id] = { ...prev, confianca: prev.confianca === nivel ? null : nivel };
  persistExamState();
  renderCurrentQuestion();
  renderSidebarGrid();
}

let longPressTimer = null;
let longPressTriggered = false;

function startLongPressRiscar(letra) {
  longPressTriggered = false;
  cancelLongPressRiscar();
  longPressTimer = setTimeout(() => {
    longPressTriggered = true;
    toggleRiscarAlternativa(letra);
  }, 450);
}

function cancelLongPressRiscar() {
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

function selectAlternativa(letra) {
  if (longPressTriggered) {
    longPressTriggered = false;
    return;
  }
  const q = examState.questoes[examState.currentIndex];
  const prev = examState.respostas[q.id] || { alternativa: null, revisao: false, riscadas: [] };
  const nova = prev.alternativa === letra ? null : letra;
  examState.respostas[q.id] = { ...prev, alternativa: nova };
  persistExamState();
  renderCurrentQuestion();
  renderSidebarGrid();
}

function toggleRiscarAlternativa(letra) {
  const q = examState.questoes[examState.currentIndex];
  const prev = examState.respostas[q.id] || { alternativa: null, revisao: false, riscadas: [] };
  const riscadas = new Set(Array.isArray(prev.riscadas) ? prev.riscadas : []);
  if (riscadas.has(letra)) riscadas.delete(letra);
  else riscadas.add(letra);
  examState.respostas[q.id] = { ...prev, riscadas: Array.from(riscadas) };
  persistExamState();
  renderCurrentQuestion();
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
  const buttons = [];
  examState.questoes.forEach((q, idx) => {
    const r = examState.respostas[q.id];
    const hasAnswer = Boolean(r && r.alternativa);
    const isReview = Boolean(r && r.revisao);
    const isDuvida = Boolean(r && (r.confianca === 'duvida' || r.confianca === 'chute'));
    if (hasAnswer) answeredCount++;

    if (sidebarFilter === 'branco' && hasAnswer) return;
    if (sidebarFilter === 'revisao' && !isReview) return;
    if (sidebarFilter === 'duvida' && !isDuvida) return;

    let bg = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
    if (isReview) bg = 'bg-amber-500 text-white';
    else if (hasAnswer) bg = 'bg-emerald-600 text-white';
    const ring = idx === examState.currentIndex ? 'ring-2 ring-indigo-500' : '';
    buttons.push(`<button onclick="goToQuestion(${idx})" class="h-8 rounded-lg text-xs font-bold ${bg} ${ring}">${q.numero}</button>`);
  });

  document.getElementById('sim-grid-questoes').innerHTML = buttons.length
    ? buttons.join('')
    : '<p class="col-span-full text-xs text-slate-500 py-2">Nenhuma questão neste filtro.</p>';
  document.getElementById('sim-progresso-texto').textContent = `${answeredCount}/${examState.questoes.length}`;
}

// Atalhos de teclado seguros (ignora Ctrl/Alt/Cmd)
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    closeFinishModal();
    return;
  }
  if (currentView !== 'simulado' || !examState) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

  const key = e.key.toUpperCase();
  if (['A', 'B', 'C', 'D', 'E'].includes(key)) {
    const q = examState.questoes[examState.currentIndex];
    if (key === 'E' && !(q.alternativa_e && q.alternativa_e.trim())) return;
    selectAlternativa(key);
  } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
    nextQuestion();
  } else if (e.key === 'ArrowLeft') {
    prevQuestion();
  } else if (key === 'R') {
    toggleRevisao();
  } else if (key === 'P') {
    toggleTimerPause();
  }
});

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
  if (isSubmitting || !examState) return;
  isSubmitting = true;
  closeFinishModal();
  const notaCorte = examState.notaCorte || getNotaCorteProva(examState.titulo);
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
      confianca: r.confianca || null,
      tempo_segundos: (examState.tempos && examState.tempos[q.id]) || 0,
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
    nota_corte: notaCorte,
    data_fim: new Date().toISOString(),
    tempo_gasto_segundos: examState.elapsedSec,
    total_questoes: totalQuestoes,
    total_acertos: totalAcertos,
    percentual,
    aprovado: percentual >= notaCorte,
    breakdown_disciplinas: breakdown,
    itens,
  };

  const list = getTentativas();
  list.unshift(tentativa);
  saveTentativas(list);
  localStorage.removeItem(KEY_EXAM);
  examState = null;
  isSubmitting = false;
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

  const corte = result.nota_corte || getNotaCorteProva(result.prova_titulo);
  const banner = document.getElementById('res-banner');
  const badge = document.getElementById('res-status-badge');
  if (result.aprovado) {
    banner.className = 'p-5 sm:p-6 rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 flex flex-wrap items-center justify-between gap-4';
    badge.className = 'px-4 py-2 rounded-xl text-sm sm:text-lg font-bold bg-emerald-600 text-white';
    badge.textContent = `APROVADO (≥ ${corte}%)`;
  } else {
    banner.className = 'p-5 sm:p-6 rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 flex flex-wrap items-center justify-between gap-4';
    badge.className = 'px-4 py-2 rounded-xl text-sm sm:text-lg font-bold bg-rose-600 text-white';
    badge.textContent = `REPROVADO (< ${corte}%)`;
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

  // Popular filtro de disciplinas da revisão e limpar busca
  const selDisc = document.getElementById('select-review-disciplina');
  if (selDisc) {
    const discs = Array.from(new Set((result.itens || []).map(i => i.disciplina))).sort();
    selDisc.innerHTML = '<option value="TODAS">Todas as disciplinas</option>' +
      discs.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  }
  const searchEl = document.getElementById('input-review-search');
  if (searchEl) searchEl.value = '';

  filterReview('erradas');
}

function filterReview(mode) {
  currentReviewFilter = mode;
  ['erradas', 'acertadas', 'branco', 'revisao', 'duvida', 'todas'].forEach(m => {
    const btn = document.getElementById(`tab-${m}`);
    if (btn) {
      btn.className = m === mode
        ? 'px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-indigo-600 text-white'
        : 'px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-200 dark:bg-slate-800';
    }
  });

  const comments = getCommentsMap();
  const discFilter = document.getElementById('select-review-disciplina')?.value || 'TODAS';
  const query = (document.getElementById('input-review-search')?.value || '').trim().toLowerCase();

  let itens = currentResult.itens;
  if (mode === 'erradas') itens = itens.filter(i => !i.correta && i.alternativa_marcada);
  if (mode === 'acertadas') itens = itens.filter(i => i.correta);
  if (mode === 'branco') itens = itens.filter(i => !i.alternativa_marcada);
  if (mode === 'revisao') itens = itens.filter(i => i.marcada_para_revisao);
  if (mode === 'duvida') itens = itens.filter(i => i.confianca === 'duvida' || i.confianca === 'chute');

  if (discFilter !== 'TODAS') {
    itens = itens.filter(i => i.disciplina === discFilter);
  }
  if (query) {
    itens = itens.filter(i => {
      const c = (comments[i.questao_id] !== undefined ? comments[i.questao_id] : (i.comentario || '')).toLowerCase();
      return (i.enunciado || '').toLowerCase().includes(query)
        || (i.disciplina || '').toLowerCase().includes(query)
        || c.includes(query);
    });
  }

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
          <div class="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            ${item.tempo_segundos ? `<span class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">⏱️ ${formatTime(item.tempo_segundos)}</span>` : ''}
            ${item.confianca ? `<span class="px-2 py-1 rounded ${item.confianca === 'certeza' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : item.confianca === 'duvida' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'}">${item.confianca === 'certeza' ? '✓ Certeza' : item.confianca === 'duvida' ? '? Dúvida' : '🎲 Chute'}</span>` : ''}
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
