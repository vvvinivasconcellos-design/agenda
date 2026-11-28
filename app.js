(() => {
  "use strict";

  // ---------- Datas (sempre "AAAA-MM-DD" no fuso local, sem conversão UTC) ----------
  const pad = (n) => String(n).padStart(2, "0");
  const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const hojeIso = () => isoLocal(new Date());
  const somaDias = (iso, n) => { const d = parseIso(iso); d.setDate(d.getDate() + n); return isoLocal(d); };
  const DSEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const fmtData = (iso) => { const d = parseIso(iso); return `${DSEM[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---------- Armazenamento: local ou Supabase, mesma interface ----------
  const CHAVE_LOCAL = "agenda.tarefas.v1";
  const lerLocal = () => { try { return JSON.parse(localStorage.getItem(CHAVE_LOCAL)) || []; } catch { return []; } };
  const gravarLocal = (arr) => { try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(arr)); } catch (e) { alertaErro(e); } };
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  const lojaLocal = {
    async listar() { return lerLocal(); },
    async criar(t) { const arr = lerLocal(); const n = { ...t, id: novoId(), criado_em: new Date().toISOString() }; arr.push(n); gravarLocal(arr); return n; },
    async criarVarias(ts) { for (const t of ts) await this.criar(t); },
    async atualizar(id, campos) { const arr = lerLocal().map((t) => (t.id === id ? { ...t, ...campos } : t)); gravarLocal(arr); },
    async apagar(id) { gravarLocal(lerLocal().filter((t) => t.id !== id)); },
  };

  const cfg = window.AGENDA_CONFIG || {};
  const usaNuvem = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = usaNuvem ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  const CAMPOS = ["titulo", "categoria", "materia", "data", "prioridade", "notas", "concluida"];
  const limpa = (t) => Object.fromEntries(CAMPOS.filter((k) => k in t).map((k) => [k, t[k] === "" ? null : t[k]]));

  const lojaNuvem = {
    async listar() {
      const { data, error } = await sb.from("tarefas").select("*").order("data", { ascending: true, nullsFirst: false });
      if (error) throw error; return data;
    },
    async criar(t) { const { data, error } = await sb.from("tarefas").insert(limpa(t)).select().single(); if (error) throw error; return data; },
    async criarVarias(ts) { const { error } = await sb.from("tarefas").insert(ts.map(limpa)); if (error) throw error; },
    async atualizar(id, campos) { const { error } = await sb.from("tarefas").update(limpa(campos)).eq("id", id); if (error) throw error; },
    async apagar(id) { const { error } = await sb.from("tarefas").delete().eq("id", id); if (error) throw error; },
  };

  const loja = usaNuvem ? lojaNuvem : lojaLocal;

  // ---------- Estado ----------
  let tarefas = [];
  let vista = "lista";
  let mesCal = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  let editandoId = null;

  function alertaErro(e) { console.error(e); alert("Erro: " + (e?.message || e)); }

  async function recarregar() {
    try { tarefas = await loja.listar(); } catch (e) { alertaErro(e); tarefas = []; return render(); }
    render();
    await semearSeVazia();
  }

  // ---------- Filtros ----------
  function filtradas() {
    const cat = $("f-categoria").value, mat = $("f-materia").value, verFeitas = $("f-concluidas").checked;
    return tarefas.filter((t) => (!cat || t.categoria === cat) && (!mat || (t.materia || "") === mat) && (verFeitas || !t.concluida));
  }

  function atualizarMaterias() {
    const mats = [...new Set(tarefas.map((t) => t.materia).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const sel = $("f-materia"), atual = sel.value;
    sel.innerHTML = '<option value="">Todas as matérias</option>' + mats.map((m) => `<option>${esc(m)}</option>`).join("");
    if (mats.includes(atual)) sel.value = atual;
    $("lista-materias").innerHTML = mats.map((m) => `<option value="${esc(m)}">`).join("");
  }

  // ---------- Render ----------
  const ordemPrio = { alta: 0, media: 1, baixa: 2 };
  const ordena = (a, b) => (a.data || "9999").localeCompare(b.data || "9999") || ordemPrio[a.prioridade] - ordemPrio[b.prioridade];

  function cartao(t) {
    const hoje = hojeIso();
    const cls = ["tarefa"];
    if (t.concluida) cls.push("feita");
    else if (t.data && t.data < hoje) cls.push("atrasada");
    else if (t.data === hoje) cls.push("hoje");
    return `<div class="${cls.join(" ")}" data-id="${esc(t.id)}">
      <input type="checkbox" class="t-check" ${t.concluida ? "checked" : ""} aria-label="Concluída">
      <span class="prio ${esc(t.prioridade)}" title="Prioridade ${esc(t.prioridade)}"></span>
      <div class="t-corpo">
        <div class="t-titulo">${esc(t.titulo)}</div>
        <div class="t-meta">
          <span class="tag ${esc(t.categoria)}">${t.categoria === "trabalho" ? "Trabalho" : "Estudos"}</span>
          ${t.materia ? `<span>${esc(t.materia)}</span>` : ""}
          ${t.data ? `<span>${fmtData(t.data)}</span>` : "<span>sem data</span>"}
        </div>
        ${t.notas ? `<div class="t-notas">${esc(t.notas)}</div>` : ""}
      </div>
    </div>`;
  }

  function renderResumo() {
    const hoje = hojeIso(), em7 = somaDias(hoje, 7);
    const abertas = tarefas.filter((t) => !t.concluida);
    const n = {
      atrasadas: abertas.filter((t) => t.data && t.data < hoje).length,
      hoje: abertas.filter((t) => t.data === hoje).length,
      semana: abertas.filter((t) => t.data && t.data > hoje && t.data <= em7).length,
      provas: abertas.filter((t) => t.data && t.data >= hoje && /^(prova|avalia|teste|recupera)/i.test(t.titulo)).length,
    };
    $("resumo").innerHTML = `
      <div class="num ${n.atrasadas ? "alerta" : ""}"><b>${n.atrasadas}</b><span>atrasadas</span></div>
      <div class="num"><b>${n.hoje}</b><span>para hoje</span></div>
      <div class="num"><b>${n.semana}</b><span>próximos 7 dias</span></div>
      <div class="num"><b>${n.provas}</b><span>provas pela frente</span></div>`;
  }

  function renderLista() {
    const hoje = hojeIso(), em7 = somaDias(hoje, 7);
    const lista = filtradas().sort(ordena);
    const grupos = [
      ["Atrasadas", (t) => !t.concluida && t.data && t.data < hoje],
      ["Hoje", (t) => t.data === hoje],
      ["Próximos 7 dias", (t) => t.data && t.data > hoje && t.data <= em7],
      ["Depois", (t) => t.data && t.data > em7],
      ["Sem data", (t) => !t.data],
      ["Concluídas antigas", (t) => t.concluida && t.data && t.data < hoje],
    ];
    const usados = new Set();
    let html = "";
    for (const [nome, f] of grupos) {
      const itens = lista.filter((t) => !usados.has(t.id) && f(t));
      itens.forEach((t) => usados.add(t.id));
      if (itens.length) html += `<div class="grupo"><h3>${nome} · ${itens.length}</h3>${itens.map(cartao).join("")}</div>`;
    }
    $("vista-lista").innerHTML = html || '<p class="vazio">Nenhuma tarefa. Clique em “+ Nova tarefa”.</p>';
  }

  function renderCalendario() {
    const ano = mesCal.getFullYear(), mes = mesCal.getMonth();
    const tit = mesCal.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    $("cal-titulo").textContent = tit.charAt(0).toUpperCase() + tit.slice(1);
    const inicio = new Date(ano, mes, 1 - new Date(ano, mes, 1).getDay());
    const porDia = {};
    for (const t of filtradas()) if (t.data) (porDia[t.data] ||= []).push(t);
    const hoje = hojeIso();
    let html = DSEM.map((d) => `<div class="cal-dsem">${d}</div>`).join("");
    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio); d.setDate(inicio.getDate() + i);
      const iso = isoLocal(d), itens = (porDia[iso] || []).sort(ordena);
      const cls = ["cal-dia"];
      if (d.getMonth() !== mes) cls.push("fora");
      if (iso === hoje) cls.push("hoje");
      if (itens.length) cls.push("tem");
      html += `<div class="${cls.join(" ")}" data-dia="${iso}"><div class="cal-num">${d.getDate()}</div>
        ${itens.slice(0, 4).map((t) => `<div class="cal-item ${esc(t.categoria)} ${t.concluida ? "feita" : ""}" data-id="${esc(t.id)}" title="${esc(t.titulo)}">${esc(t.titulo)}</div>`).join("")}
        ${itens.length > 4 ? `<div class="cal-item">+${itens.length - 4}</div>` : ""}</div>`;
    }
    $("cal-grade").innerHTML = html;
  }

  function render() {
    atualizarMaterias();
    renderResumo();
    $("vista-lista").hidden = vista !== "lista";
    $("vista-calendario").hidden = vista !== "calendario";
    if (vista === "lista") renderLista(); else renderCalendario();
  }

  // ---------- Formulário ----------
  function abrirForm(t = null, dataPadrao = "") {
    editandoId = t?.id || null;
    $("dlg-titulo").textContent = t ? "Editar tarefa" : "Nova tarefa";
    $("t-titulo").value = t?.titulo || "";
    $("t-categoria").value = t?.categoria || $("f-categoria").value || "estudos";
    $("t-materia").value = t?.materia || "";
    $("t-data").value = t?.data || dataPadrao;
    $("t-prioridade").value = t?.prioridade || "media";
    $("t-notas").value = t?.notas || "";
    $("t-apagar").hidden = !t;
    $("dlg").showModal();
    $("t-titulo").focus();
  }

  $("form-tarefa").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const dados = {
      titulo: $("t-titulo").value.trim(),
      categoria: $("t-categoria").value,
      materia: $("t-materia").value.trim() || null,
      data: $("t-data").value || null,
      prioridade: $("t-prioridade").value,
      notas: $("t-notas").value.trim() || null,
    };
    if (!dados.titulo) return;
    try {
      if (editandoId) await loja.atualizar(editandoId, dados);
      else await loja.criar({ ...dados, concluida: false });
      $("dlg").close();
      await recarregar();
    } catch (e) { alertaErro(e); }
  });
  $("t-cancelar").addEventListener("click", () => $("dlg").close());
  $("t-apagar").addEventListener("click", async () => {
    if (!editandoId || !confirm("Apagar esta tarefa? Não dá para desfazer.")) return;
    try { await loja.apagar(editandoId); $("dlg").close(); await recarregar(); } catch (e) { alertaErro(e); }
  });

  // ---------- Eventos da página ----------
  $("btn-nova").addEventListener("click", () => abrirForm());
  ["f-categoria", "f-materia", "f-concluidas"].forEach((id) => $(id).addEventListener("change", render));
  document.querySelectorAll(".aba").forEach((b) => b.addEventListener("click", () => {
    vista = b.dataset.vista;
    document.querySelectorAll(".aba").forEach((x) => x.classList.toggle("ativa", x === b));
    render();
  }));
  $("cal-ant").addEventListener("click", () => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() - 1, 1); render(); });
  $("cal-prox").addEventListener("click", () => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() + 1, 1); render(); });

  $("vista-lista").addEventListener("click", async (ev) => {
    const card = ev.target.closest(".tarefa"); if (!card) return;
    const t = tarefas.find((x) => String(x.id) === card.dataset.id); if (!t) return;
    if (ev.target.classList.contains("t-check")) {
      try { await loja.atualizar(t.id, { concluida: ev.target.checked }); await recarregar(); } catch (e) { alertaErro(e); }
    } else abrirForm(t);
  });
  $("cal-grade").addEventListener("click", (ev) => {
    const item = ev.target.closest(".cal-item[data-id]");
    if (item) { const t = tarefas.find((x) => String(x.id) === item.dataset.id); if (t) return abrirForm(t); }
    const dia = ev.target.closest(".cal-dia"); if (dia) abrirForm(null, dia.dataset.dia);
  });

  // ---------- Backup ----------
  $("btn-exportar").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(tarefas.map((t) => ({ ...limpa(t), id: t.id })), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `agenda-backup-${hojeIso()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("in-importar").addEventListener("change", async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      const arr = JSON.parse(await f.text());
      if (!Array.isArray(arr)) throw new Error("Arquivo inválido");
      const existentes = new Set(tarefas.map((t) => `${t.titulo}|${t.data}`));
      const novas = arr.filter((t) => t && t.titulo && !existentes.has(`${t.titulo}|${t.data}`)).map(limpa);
      await loja.criarVarias(novas);
      alert(`${novas.length} tarefa(s) importada(s).`);
      await recarregar();
    } catch (e) { alertaErro(e); }
  });

  // ---------- Provas e entregas levantadas do Classroom (nov/2026) ----------
  const SEED = [
    { data: "2026-12-01", materia: "Inglês", titulo: "Entregar Evaluative Task: Review for the Written Test", prioridade: "alta" },
    { data: "2026-12-01", materia: "Eletrônica (1º Ano)", titulo: "Trabalho 8: Eagle CAD 6.6 – Sistema de Som Sem Fio", prioridade: "alta" },
    { data: "2026-12-01", materia: "Inglês", titulo: "Devolução das provas e resultados", prioridade: "baixa" },
    { data: "2026-12-03", materia: "Matemática", titulo: "Avaliação 3 (trimestral) – todo o 3º tri, 12 pts", prioridade: "alta" },
    { data: "2026-12-03", materia: "Artes", titulo: "Entregar Mosaico com EVA", prioridade: "media" },
    { data: "2026-12-07", materia: "Português", titulo: "Prova trimestral de LP – 8 pts", prioridade: "alta" },
    { data: "2026-12-08", materia: "Inglês", titulo: "Prova de recuperação (Make-up Test)", prioridade: "media" },
    { data: "2026-12-08", materia: "Eletrônica (1º Ano)", titulo: "Recuperação 3º tri: Ideias Práticas", prioridade: "media" },
    { data: "2026-12-12", materia: "Matemática", titulo: "Recuperação – todo o 3º tri, 12 pts", prioridade: "media", notas: "12/12 cai num sábado: confirmar a data com a profe Camila." },
    { data: "2026-12-14", materia: "Português", titulo: "Prova de recuperação de LP", prioridade: "media" },
    { data: "2026-12-15", materia: "Inglês", titulo: "Resultados finais", prioridade: "baixa" },
  ].map((t) => ({ categoria: "estudos", concluida: false, notas: null, ...t }));

  // Coloca as provas automaticamente na primeira vez que a agenda abre vazia.
  // A marca no navegador evita que elas voltem se você apagar tudo depois.
  const CHAVE_SEED = "agenda.seed.classroom.v1";
  let semeadura = null; // roda no máximo uma vez por abertura da página
  function semearSeVazia() {
    if (tarefas.length) return;
    let jaFeito = false;
    try { jaFeito = localStorage.getItem(CHAVE_SEED) === "1"; } catch {}
    if (jaFeito) return;
    semeadura ||= (async () => {
      try {
        // Relê do banco logo antes de inserir e só cria o que ainda não existe.
        const atuais = await loja.listar();
        const existentes = new Set(atuais.map((t) => `${t.titulo}|${t.data}`));
        const faltam = atuais.length ? [] : SEED.filter((t) => !existentes.has(`${t.titulo}|${t.data}`));
        if (faltam.length) await loja.criarVarias(faltam);
        try { localStorage.setItem(CHAVE_SEED, "1"); } catch {}
        tarefas = await loja.listar();
        render();
      } catch (e) { alertaErro(e); }
    })();
    return semeadura;
  }

  // ---------- Login (modo nuvem) ----------
  function mostrarApp(logado) {
    $("tela-login").hidden = logado;
    $("app").hidden = !logado;
    $("btn-sair").hidden = !(usaNuvem && logado);
  }

  async function iniciar() {
    $("modo").textContent = usaNuvem ? "Sincronizado" : "Modo local (só neste navegador)";
    if (!usaNuvem) { mostrarApp(true); return recarregar(); }

    const { data: { session } } = await sb.auth.getSession();
    mostrarApp(Boolean(session));
    if (session) await recarregar();
    sb.auth.onAuthStateChange((ev, sess) => {
      if (ev === "PASSWORD_RECOVERY") {
        $("tela-login").hidden = true; $("app").hidden = true; $("tela-nova-senha").hidden = false;
        return;
      }
      if (!$("tela-nova-senha").hidden) return;
      mostrarApp(Boolean(sess)); if (sess) recarregar(); else tarefas = [];
    });

    $("btn-esqueci").addEventListener("click", async () => {
      const email = $("login-email").value.trim();
      if (!email) { $("login-msg").textContent = "Digite seu e-mail acima e clique de novo em “Esqueci a senha”."; return; }
      $("login-msg").textContent = "Enviando…";
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      $("login-msg").textContent = error ? "Erro: " + error.message : "Se o e-mail estiver cadastrado, chega um link para criar uma nova senha. Veja também o Spam.";
    });

    $("form-nova-senha").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      $("nova-senha-msg").textContent = "Salvando…";
      const { error } = await sb.auth.updateUser({ password: $("nova-senha").value });
      if (error) { $("nova-senha-msg").textContent = "Erro: " + error.message; return; }
      $("tela-nova-senha").hidden = true;
      history.replaceState(null, "", location.pathname);
      mostrarApp(true); recarregar();
    });

    $("form-login").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      $("login-msg").textContent = "Entrando…";
      const { error } = await sb.auth.signInWithPassword({ email: $("login-email").value, password: $("login-senha").value });
      $("login-msg").textContent = error ? "Não foi possível entrar: " + error.message : "";
    });
    $("btn-cadastrar").addEventListener("click", async () => {
      const email = $("login-email").value, password = $("login-senha").value;
      if (!email || password.length < 6) { $("login-msg").textContent = "Preencha e-mail e uma senha com 6+ caracteres."; return; }
      const { error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      $("login-msg").textContent = error ? "Erro: " + error.message : "Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.";
    });
    $("btn-sair").addEventListener("click", () => sb.auth.signOut());
  }

  iniciar().catch(alertaErro);
})();
