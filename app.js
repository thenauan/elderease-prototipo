'use strict';
/* -------------------------------------------------------------------------
 * Protótipo de launcher Android para idosos (TP IHC, parte 3).
 * HTML + CSS + JS sem dependências. Estado só em memória: recarregar reinicia.
 *
 * Arquitetura:
 * - S: estado global (preferências, apps, agenda, memória, pilha de telas).
 * - T[id]: cada tela tem render(p) → HTML, e opcionalmente after() e fora().
 *   Cada cena do diagrama de interação é uma tela; cada fala é um botão,
 *   uma mensagem ou uma transição.
 * - A[nome]: ações disparadas por data-a="nome" data-v="valor" (delegação).
 * - go()/voltar(): pilha de navegação. A transição indica o tipo de fala:
 *   turnstile = acesso a um fluxo, continuum = resposta de sucesso,
 *   volta = fala de retorno, troca = sem animação.
 * - proc(): processamento do sistema (bloqueia a entrada e mostra uma frase).
 * - Rupturas: a tela continua, mostra .aviso e realça os campos (.realce/.pulsa).
 * - Ajuda: qualquer elemento com data-help="chave" pode ser explicado (EXPL).
 * ------------------------------------------------------------------------- */

/* Utilidades: DOM, datas, horários e formatação (pt-BR). */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const espera = ms => new Promise(r => setTimeout(r, ms));
const anim = ms => espera(RM.matches ? 0 : ms);
const pad = n => String(n).padStart(2, '0');
const hm = m => m == null ? '--:--' : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const agoraMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const hoje0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const somaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const deIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const DIAS_C = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function dataExtenso(s) {
  const d = deIso(s), base = `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  if (s === iso(hoje0())) return 'Hoje, ' + base;
  if (s === iso(somaDias(hoje0(), 1))) return 'Amanhã, ' + base;
  return cap(base);
}
const dataCurta = s => { const d = deIso(s); return `${DIAS[d.getDay()].split('-')[0]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
const gb = mb => mb >= 1000 ? (mb / 1000).toFixed(1).replace('.', ',') + ' GB' : mb + ' MB';
const gbF = mb => (mb / 1000).toFixed(1).replace('.', ',') + ' GB';
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function proxQuinta() { let d = somaDias(hoje0(), 1); while (d.getDay() !== 4) d = somaDias(d, 1); return iso(d); }
function diasTxt(dias) {
  if (dias.length === 7) return 'Todos os dias';
  if (!dias.length) return 'Só uma vez';
  if (dias.length === 5 && [1, 2, 3, 4, 5].every(i => dias.includes(i))) return 'Segunda a sexta';
  return [...dias].sort().map(i => DIAS_C[i]).join(', ');
}
function usoTxt(a) {
  if (a.emUso) return 'em uso: sendo enviado no WhatsApp';
  if (a.dias == null) return '';
  if (a.dias < 30) return `aberto há ${a.dias} dias`;
  if (a.dias < 365) return `aberto há ${Math.round(a.dias / 30)} meses`;
  const n = Math.round(a.dias / 365); return `aberto há ${n} ano${n > 1 ? 's' : ''}`;
}

/* Ícones SVG de linha 24×24. Genéricos: nenhum logotipo de marca. */
const IC = {
  telefone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  camera: '<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/>',
  conversa: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  galeria: '<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  contatos: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  sms: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 6l9 7 9-7"/>',
  globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  banco: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M8 7h8M8 12h1M12 12h1M15 12h1M8 16h1M12 16h1M15 16h1"/>',
  loja: '<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="1"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  memoria: '<rect x="6" y="6" width="12" height="12"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  letra: '<path d="M3 19 8 5l5 14M5 14h6M14 19l3.5-9 3.5 9M15.2 16h4.6"/>',
  grade: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  lupa: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
  ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  seta: '<path d="M9 5l7 7-7 7"/>',
  inicio: '<circle cx="12" cy="12" r="8"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  menos: '<path d="M5 12h14"/>',
  lixeira: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  app: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 12h6M12 9v6"/>',
  alarme: '<circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M5 4 3 6M19 4l2 2"/>',
  timer: '<path d="M6 3h12M6 21h12M7 3v3l5 6-5 6v3M17 3v3l-5 6 5 6v3"/>',
  cronometro: '<circle cx="12" cy="14" r="7"/><path d="M12 14v-4M10 3h4M12 3v4"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  remedio: '<path d="M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z"/><path d="m7 7 7 7"/>',
  exame: '<path d="M9 3h6M10 3v13a2 2 0 0 0 4 0V3M10 10h4"/>',
  consulta: '<path d="M6 3v5a4 4 0 0 0 8 0V3M10 12v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/>',
  sino: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
  aviso: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  virar: '<path d="M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a5 5 0 0 0-9 3M20 12a8 8 0 0 1-14 5l-2 2v-6h6l-2 2a5 5 0 0 0 9-3"/>',
  enviar: '<path d="M4 12 20 4l-6 16-2-6z"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  tarefas: '<path d="M10 6h11M10 12h11M10 18h11M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  contraste: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor"/>',
  pasta: '<path d="M3 6h7l2 2h9v11H3z"/>',
  apagar: '<path d="M8 5h12v14H8l-5-7z"/><path d="m11 9 6 6M17 9l-6 6"/>',
  copia: '<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>',
  foto: '<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
  ajustes: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
};
const icon = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${IC[n] || ''}</svg>`;

/* Dados simulados (tirados das personas e dos cenários) e estado inicial. */
const FS = { normal: 18, grande: 23, muito: 28 };
const LIM = { pequeno: 12, medio: 9, grande: 6 };
const NOMES = {
  blocos: { pequeno: 'Pequenos', medio: 'Médios', grande: 'Grandes' },
  contraste: { padrao: 'Cores normais', amarelo: 'Amarelo sobre preto', claro: 'Preto sobre branco' },
  fs: { normal: 'Normal', grande: 'Grande', muito: 'Muito grande' },
  trava: { true: 'Ligada', false: 'Desligada' },
};
const PARAMS = [
  ['blocos', 'Tamanho dos blocos', 'grade', ['pequeno', 'medio', 'grande']],
  ['contraste', 'Cores da tela', 'contraste', ['padrao', 'amarelo', 'claro']],
  ['fs', 'Tamanho da letra', 'letra', ['normal', 'grande', 'muito']],
  ['trava', 'Trava dos blocos', 'cadeado', [true, false]],
];
const APPS0 = [
  { id: 'whatsapp', nome: 'WhatsApp', freq: 56, cor: '#008A00', ic: 'conversa', desc: 'Serve para mandar mensagens escritas, áudios e fotos para a família e os amigos, e também para fazer ligações pela internet.' },
  { id: 'telefone', nome: 'Telefone', freq: 42, cor: '#0050EF', ic: 'telefone', essencial: true, desc: 'Serve para fazer e receber ligações comuns.' },
  { id: 'camera', nome: 'Câmera', freq: 20, cor: '#A20025', ic: 'camera', desc: 'Serve para tirar fotos e gravar vídeos.' },
  { id: 'galeria', nome: 'Galeria', freq: 18, cor: '#6A00FF', ic: 'galeria', desc: 'É onde ficam guardadas as fotos e os vídeos que você tirou ou recebeu.' },
  { id: 'youtube', nome: 'YouTube', freq: 12, cor: '#D80073', ic: 'video', desc: 'Serve para assistir vídeos de todo tipo: receitas, músicas, notícias, aulas.' },
  { id: 'contatos', nome: 'Contatos', freq: 9, cor: '#825A2C', ic: 'contatos', desc: 'É a sua agenda de telefones: os nomes e números das pessoas.' },
  { id: 'sms', nome: 'Mensagens SMS', freq: 7, cor: '#00747D', ic: 'sms', desc: 'Mensagens de texto comuns, que chegam mesmo sem internet. Bancos e lojas costumam mandar códigos por aqui.' },
  { id: 'google', nome: 'Google', freq: 6, cor: '#0050EF', ic: 'globo', desc: 'Serve para pesquisar qualquer assunto e tirar dúvidas na internet. Você também pode perguntar pela barra "Pergunte ou procure algo".' },
  { id: 'banco', nome: 'Banco', freq: 4, cor: '#5A6A7A', ic: 'banco', desc: 'Serve para ver o saldo, pagar contas e fazer Pix.' },
  { id: 'calculadora', nome: 'Calculadora', freq: 3, cor: '#825A2C', ic: 'calc', desc: 'Serve para fazer contas.' },
  { id: 'playstore', nome: 'Play Store', freq: 2, cor: '#008A00', ic: 'loja', desc: 'É a loja onde você baixa aplicativos novos para o celular.' },
  { id: 'config', nome: 'Configurações', freq: 1, cor: '#5A6A7A', ic: 'engrenagem', desc: 'É onde ficam os ajustes gerais do celular.' },
];
const TIPOS = { remedio: ['Remédio', 'remedio'], exame: ['Exame', 'exame'], consulta: ['Consulta', 'consulta'], outro: ['Outro', 'calendario'] };
const REC = { nao: 'Não repete', dia: 'Todo dia', semana: 'Toda semana', mes: 'Todo mês' };
const PLACE = { remedio: 'Ex.: Remédio da pressão', exame: 'Ex.: Exame de sangue', consulta: 'Ex.: Cardiologista', outro: 'Ex.: Vacina da gripe' };
// Pergunta do campo de nome conforme o tipo (o "nome" sozinho era ambíguo).
const PERG_NOME = { consulta: 'Qual consulta?', exame: 'Qual exame?', remedio: 'Qual remédio?', outro: 'Como quer chamar?' };
// Sugestões de toque para o nome: mesmo padrão dos chips do alarme (evita digitar).
const SUG_NOME = {
  consulta: ['Cardiologista', 'Clínico geral', 'Oftalmologista', 'Dentista'],
  exame: ['Exame de sangue', 'Exame de urina', 'Raio-X', 'Ultrassom'],
  remedio: ['Remédio da pressão', 'Remédio do colesterol', 'Vitamina D'],
  outro: [],
};

let S;
function novoEstado() {
  const h = hoje0();
  return {
    pref: { blocos: 'medio', contraste: 'padrao', fs: 'normal', trava: false },
    perfil: false, config: false,
    apps: APPS0.map(a => ({ ...a })),
    prio: [],
    alarmes: [
      { nome: 'Remédio da pressão', hora: 470, dias: [0, 1, 2, 3, 4, 5, 6] },
      { nome: 'Acordar', hora: 420, dias: [1, 2, 3, 4, 5] },
    ],
    remedios: [
      { nome: 'Remédio da pressão', hora: 480 },
      { nome: 'Remédio do colesterol', hora: 840 },
      { nome: 'Vitamina D', hora: 1200 },
    ],
    eventos: [{ id: 1, tipo: 'consulta', nome: 'Consulta com cardiologista', data: iso(somaDias(h, 9)), hora: 630, rec: 'nao' }],
    seq: 2,
    mem: { total: 64000, usado: 61300 },
    temp: [
      { id: 't1', nome: 'Arquivos temporários do WhatsApp', mb: 1200, marc: true, ic: 'conversa' },
      { id: 't2', nome: 'Arquivos temporários do YouTube', mb: 850, marc: true, ic: 'video' },
      { id: 't3', nome: 'Arquivos temporários do navegador', mb: 430, marc: true, ic: 'globo' },
      { id: 't4', nome: 'Miniaturas da Galeria', mb: 310, marc: true, ic: 'galeria' },
      { id: 't5', nome: 'Arquivos do app do Banco', mb: 120, marc: false, ic: 'banco', bloqueado: true },
    ],
    arquivos: [
      { id: 'a1', nome: 'Vídeo da formatura do sobrinho (cópia)', tipo: 'video', mb: 1000, dias: 730, dup: true, sug: true },
      { id: 'a2', nome: 'Vídeo da formatura do sobrinho', tipo: 'video', mb: 1000, dias: 90 },
      { id: 'a3', nome: '48 fotos repetidas dos cachorros', tipo: 'foto', mb: 410, dias: null, dup: true, sug: true },
      { id: 'a4', nome: 'Jogo Paciência', tipo: 'app', mb: 380, dias: 300, sug: true },
      { id: 'a5', nome: 'App Supermercado', tipo: 'app', mb: 210, dias: 210, sug: true },
      { id: 'a6', nome: 'Vídeo da hidroginástica', tipo: 'video', mb: 620, dias: 14 },
      { id: 'a7', nome: 'Vídeo "Aula de cerâmica 3"', tipo: 'video', mb: 540, dias: 0, emUso: true },
      { id: 'a8', nome: 'Algumas fotos pequenas', tipo: 'foto', mb: 60, dias: 120 },
    ],
    lixeira: [],
    timer: null,
    crono: { acum: 0, ini: null },
    wa: [
      { nome: 'Filha Ana', hora: '10:42', msgs: [['ela', 'Oi! Tudo bem por aí?'], ['ela', 'Domingo vamos almoçar aí, combinado?']] },
      { nome: 'Neto Pedro', hora: '09:15', msgs: [['ela', 'Bom dia! Olha a foto do jogo de ontem 😄']] },
      { nome: 'Grupo Família', hora: 'Ontem', msgs: [['ela', 'Tia Lúcia: Parabéns pelo aniversário!'], ['ela', 'Marcos: Felicidades!']] },
      { nome: 'Irmã Lúcia', hora: 'Ontem', msgs: [['ela', 'Me liga quando puder.']] },
    ],
    contatosWa: ['Filha Ana', 'Neto Pedro', 'Irmã Lúcia', 'Vizinho Jorge', 'Dra. Marta (clínica)'],
    stack: [],
  };
}
function perfilPadrao() {
  S.pref = { blocos: 'grande', contraste: 'padrao', fs: 'grande', trava: true };
  S.perfil = true; S.config = true;
  S.prio = ['whatsapp', 'telefone', 'camera', 'galeria', 'contatos', 'youtube'];
}
const appById = id => S.apps.find(a => a.id === id);
const porFreq = ids => [...ids].sort((a, b) => appById(b).freq - appById(a).freq);
const limite = (pref = S.pref) => LIM[pref.blocos];
const outrosApps = () => S.apps.filter(a => !S.prio.includes(a.id));
const livreMb = () => S.mem.total - S.mem.usado;

/* Tema: o #cel recebe contraste, tamanho de bloco e --fs. */
function aplicarTema() {
  const c = $('#cel');
  c.dataset.contraste = S.pref.contraste;
  c.dataset.blocos = S.pref.blocos;
  c.style.setProperty('--fs', FS[S.pref.fs] + 'px');
}
const temaAttr = (p, k = 1) => `data-contraste="${p.contraste}" data-blocos="${p.blocos}" style="--fs:${FS[p.fs] * k}px"`;

/* Navegação por pilha. substituirDesde remove do histórico as telas de um
   fluxo concluído (ex.: Voltar após salvar não retorna à revisão). */
const T = {};
const A = {};
const INP = {};
let ESC = 1;
const atual = () => S.stack[S.stack.length - 1];
const telaAtual = () => $('#telas .tela:not(.saindo)');

function go(id, p = {}, trans = 'continuum', o = {}) {
  if (o.raiz) S.stack = [];
  else if (o.substituirDesde) {
    const i = S.stack.map(e => e.id).lastIndexOf(o.substituirDesde);
    if (i >= 0) S.stack.length = i; else S.stack.pop();
  } else if (o.substituir) S.stack.pop();
  S.stack.push({ id, p });
  mostrar(trans);
}
function voltar() {
  if (fecharCamadas()) return;
  if (S.stack.length <= 1) return;
  S.stack.pop();
  mostrar('volta');
}
A.voltar = () => voltar(); // botão do cabeçalho e botões "Corrigir"/"Mudar…"
function irInicio() {
  if (!S.config) return;
  if (!$('#dialogo').hidden || !$('#proc').hidden || !$('#voz').hidden) return; // aguardando resposta
  if (H.aberta) fecharAjuda();
  go('inicio', {}, 'turnstile', { raiz: true });
}
function mostrar(trans) {
  const e = atual(), def = T[e.id];
  const cont = $('#telas');
  $$('.tela.saindo', cont).forEach(x => x.remove());
  const velho = telaAtual();
  const novo = document.createElement('section');
  novo.className = 'tela' + (def.app ? ' tela-app' : '');
  novo.dataset.id = e.id;
  novo.setAttribute('aria-label', 'Tela');
  novo.innerHTML = def.render(e.p);
  const pos = () => { def.after?.(novo, e.p, false); atualizarAjudaBtn(); };
  if (velho) {
    if (trans === 'turnstile' && !RM.matches) {
      velho.classList.add('saindo', 'sai-turn');
      setTimeout(() => velho.remove(), 230);
      setTimeout(() => { cont.appendChild(novo); novo.classList.add('entra-turn'); pos(); }, 190);
      return;
    }
    velho.remove();
  }
  cont.appendChild(novo);
  if (trans !== 'troca' && !RM.matches) novo.classList.add('entra-' + trans);
  pos();
}
function refresh(animSel) {
  const el = telaAtual(); if (!el) return;
  const e = atual(), st = el.scrollTop;
  el.innerHTML = T[e.id].render(e.p);
  el.scrollTop = st;
  T[e.id].after?.(el, e.p, true);
  if (animSel && !RM.matches) $$(animSel, el).forEach(x => { x.classList.remove('entra-continuum'); void x.offsetWidth; x.classList.add('entra-continuum'); });
}
const ativa = p => atual()?.p === p;

/* Camadas de feedback: processamento, aviso de ruptura, som de sucesso,
   diálogo modal e voz simulada (transcrição palavra por palavra). */
async function proc(frase = '', ms = 800) {
  const l = $('#proc');
  $('.proc-frase', l).textContent = frase;
  $('.proc-frase', l).hidden = !frase;
  l.hidden = false;
  await espera(ms);
  l.hidden = true;
}
const avisoHTML = t => t ? `<div class="aviso" role="alert">${icon('aviso')}<span>${t}</span></div>` : '';
const rc = (err, k) => err && err.campos.includes(k) ? 'realce' : '';
function pulsar(sels) {
  const el = telaAtual(); if (!el) return;
  $('.aviso', el)?.scrollIntoView({ block: 'nearest' });
  sels.forEach(s => $$(s, el).forEach(x => { x.classList.remove('pulsa'); void x.offsetWidth; x.classList.add('pulsa'); }));
}
function avisoTemp(texto, sels) {
  const el = telaAtual(), slot = el && $('.aviso-slot', el); if (!slot) return;
  slot.innerHTML = avisoHTML(texto);
  sels.forEach(s => $$(s, el).forEach(x => {
    x.classList.add('realce'); x.classList.remove('pulsa'); void x.offsetWidth; x.classList.add('pulsa');
  }));
}
const checkHTML = () => `<div class="check-ok" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27l7.5 7.5L38 19"/></svg></div>`;

let AC = null;
function audio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } }
function som(tipo = 'ok') {
  if (!AC) return;
  const notas = tipo === 'ok' ? [660, 990] : [880, 660, 880, 660, 880];
  notas.forEach((f, i) => {
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * 0.15;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.34);
  });
}

function dialogo({ titulo, texto, botoes }) {
  return new Promise(res => {
    const d = $('#dialogo');
    d.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t">
      <h2 id="dlg-t" class="dlg-tit">${titulo}</h2>${texto ? `<p class="dlg-txt">${texto}</p>` : ''}
      <div class="dlg-bts">${botoes.map((b, i) => `<button class="btn ${b.cls || ''}" data-dlg="${i}">${b.html || esc(b.rotulo)}</button>`).join('')}</div></div>`;
    d.hidden = false;
    $('button', d)?.focus();
    d.onclick = ev => {
      const b = ev.target.closest('[data-dlg]'); if (!b) return;
      d.hidden = true; d.onclick = null;
      const bt = botoes[+b.dataset.dlg];
      res('valor' in bt ? bt.valor : +b.dataset.dlg);
    };
  });
}

async function ouvir(frase) {
  const v = $('#voz');
  v.innerHTML = `<div class="voz-card" role="status"><div class="voz-mic">${icon('mic')}</div><p class="voz-tit">Estou ouvindo…</p><p class="voz-txt"></p></div>`;
  v.hidden = false;
  await espera(800);
  const t = $('.voz-txt', v), pal = frase.split(' ');
  for (let i = 0; i < pal.length; i++) { t.textContent = '“' + pal.slice(0, i + 1).join(' ') + '”'; await espera(190); }
  $('.voz-tit', v).textContent = 'Entendi!';
  await espera(800);
  v.hidden = true;
}

/* Componentes reutilizados: cabeçalho, tiles, prévia da tela inicial,
   seletor de horário (−/+, passo de 5 min) e barra de memória. */
function cab(t, o = {}) {
  return `<header class="cab">${o.semVoltar ? '' : `<button class="cab-voltar" data-a="voltar">${icon('voltar')}<span>Voltar</span></button>`}
    <h1 class="cab-tit">${t}</h1></header>`;
}
const tileApp = a => `<button class="tile" style="--c:${a.cor}" data-a="abrirApp" data-v="${a.id}" data-app="${a.id}" data-help="app:${a.id}">${icon(a.ic, 'tile-ic')}<span class="tile-lbl">${a.nome}</span></button>`;
const tileMini = (a, teste) => teste
  ? `<button class="tile" style="--c:${a.cor}" data-a="testeToque" data-v="${a.nome}">${icon(a.ic, 'tile-ic')}<span class="tile-lbl">${a.nome}</span></button>`
  : `<div class="tile" style="--c:${a.cor}">${icon(a.ic, 'tile-ic')}<span class="tile-lbl">${a.nome}</span></div>`;
function idsPrevia(pref) {
  const base = S.prio.length ? porFreq(S.prio) : ['telefone', 'camera', 'whatsapp', 'galeria'];
  return base.slice(0, Math.min(LIM[pref.blocos], pref.blocos === 'pequeno' ? 8 : 4));
}
function miniInicio(pref, { teste = false, k = 1 } = {}) {
  return `<div class="tema mini-inicio" ${temaAttr(pref, k)}>
    <div class="mini-barra">${icon('lupa')}<span>Pergunte ou procure algo</span></div>
    <div class="grade">${idsPrevia(pref).map(id => tileMini(appById(id), teste)).join('')}</div>
    ${pref.trava ? `<div class="selo-trava">${icon('cadeado')}<span>Blocos travados</span></div>` : ''}</div>`;
}
// Visor dividido: as horas ficam sobre os botões de Hora e os minutos sobre os de Minutos.
function relogioPasso(min, act) {
  const [h, m] = min == null ? ['--', '--'] : hm(min).split(':');
  const lido = min == null ? 'Horário ainda não escolhido' : `${h} horas e ${m} minutos`;
  return `<div class="hora-passo"><output class="hora-visor ${min == null ? 'vazio' : ''}" aria-label="${lido}"><span>${h}</span><b aria-hidden="true">:</b><span>${m}</span></output>
    <div class="hora-grupos">
      <div class="hg"><span>Hora</span><div class="hg-bts"><button class="st-bt" data-a="${act}" data-v="h-" aria-label="Diminuir a hora">${icon('menos')}</button><button class="st-bt" data-a="${act}" data-v="h+" aria-label="Aumentar a hora">${icon('mais')}</button></div></div>
      <div class="hg"><span>Minutos</span><div class="hg-bts"><button class="st-bt" data-a="${act}" data-v="m-" aria-label="Diminuir os minutos">${icon('menos')}</button><button class="st-bt" data-a="${act}" data-v="m+" aria-label="Aumentar os minutos">${icon('mais')}</button></div></div>
    </div></div>`;
}
function ajustaHora(min, v) {
  if (min == null) return 480; // o primeiro toque parte de 08:00
  let h = Math.floor(min / 60), m = min % 60;
  if (v === 'h+') h = (h + 1) % 24; if (v === 'h-') h = (h + 23) % 24;
  if (v === 'm+') m = (m + 5) % 60; if (v === 'm-') m = (m + 55) % 60;
  return h * 60 + m;
}
function barraMem(usado, total, id = '') {
  const pct = usado / total * 100, cheia = pct > 90;
  return `<div class="mem" ${id}>
    <div class="mem-topo"><span>Espaço usado</span><span class="selo ${cheia ? 'selo-perigo' : 'selo-ok'}">${cheia ? 'Quase cheia' : 'Tudo certo'}</span></div>
    <div class="mem-barra" role="img" aria-label="${pct.toFixed(0)}% usado"><div class="mem-fill ${cheia ? 'cheia' : ''}" style="width:${pct}%"></div></div>
    <p class="mem-txt">${gbF(usado)} usados de ${total / 1000} GB · <strong>${gbF(total - usado)} livres</strong></p></div>`;
}

/* -------------------------------------------------------------------------
 * Configuração inicial (primeiro uso)
 * Fluxo: Aceite → Tutorial (4 cartões) → Ajuste guiado → Triagem de apps.
 * - Aceite lista as permissões que os fluxos exigem como pré-condição.
 * - Tutorial é o único acréscimo sem origem nos modelos; o cartão 3 faz o
 *   botão de ajuda real pulsar.
 * - Ao final da triagem, S.config = true ("configurações básicas realizadas").
 ------------------------------------------------------------------------- */
const PERMS = [
  ['grade', 'Ser a tela inicial do celular'],
  ['lista', 'Ver a lista de aplicativos'],
  ['letra', 'Mudar o tamanho e as cores da tela'],
  ['relogio', 'Usar o Relógio'],
  ['calendario', 'Usar a Google Agenda'],
  ['sino', 'Mostrar avisos (notificações)'],
  ['pasta', 'Ver e apagar arquivos (Gerenciador de arquivos)'],
];
T.aceite = {
  render: () => `<div class="corpo">
    <h1 class="titulo-g">Olá!</h1>
    <p class="lead">Para organizar seu celular, preciso da sua permissão para:</p>
    <ul class="perm" data-help="perm">${PERMS.map(([i, t]) => `<li>${icon(i)}<span>${t}</span></li>`).join('')}</ul>
    <button class="btn pri" data-a="aceitar" data-help="aceitar">${icon('check')}<span>Aceitar e continuar</span></button></div>`,
};
A.aceitar = () => go('tutorial', { i: 0 }, 'continuum', { raiz: true });

const TUT = [
  ['grade', 'Sua tela inicial', 'Ela vai mostrar blocos grandes com os aplicativos que você mais usa. O resto fica guardado em "Outros aplicativos".'],
  ['tarefas', 'Tarefas fáceis', 'Relógio, agenda e limpeza de memória ficam num só lugar, com passos simples.'],
  ['ajuda', 'Botão de ajuda', 'Ficou em dúvida? Toque no botão "? Ajuda" no canto da tela. Ele está piscando agora, lá embaixo.'],
  ['ajustes', 'Vamos ajustar', 'Vamos deixar a tela do seu jeito e escolher seus aplicativos.'],
];
T.tutorial = {
  render(p) {
    const [ic, t, x] = TUT[p.i], ult = p.i === TUT.length - 1;
    return `<div class="corpo">
      <p class="progresso-txt">Passo ${p.i + 1} de ${TUT.length}</p>
      <div class="barra-prog"><i style="width:${(p.i + 1) / TUT.length * 100}%"></i></div>
      <div class="tut-card laco" ${p.i === 2 ? 'data-help="ajuda"' : ''}>
        <div class="tut-ic">${icon(ic)}</div>
        <h1 class="titulo-g">${t}</h1><p class="lead">${x}</p></div>
      <div class="lado">
        <button class="btn" data-a="tutAnt" ${p.i === 0 ? 'disabled' : ''}>${icon('voltar')}<span>Voltar</span></button>
        ${ult ? `<button class="btn pri" data-a="tutComecar">Começar ajustes</button>` : `<button class="btn pri" data-a="tutProx"><span>Próximo</span>${icon('seta')}</button>`}
      </div></div>`;
  },
  after(el, p) { pulsoTut = p.i === 2; atualizarAjudaBtn(); },
};
let pulsoTut = false;
A.tutAnt = () => { const p = atual().p; if (p.i > 0) { p.i--; refresh('.laco'); } };
A.tutProx = () => { const p = atual().p; p.i++; refresh('.laco'); };
A.tutComecar = () => { pulsoTut = false; go('guiado', novoGuiado(true), 'turnstile', { raiz: true }); };

/* -------------------------------------------------------------------------
 * Tela inicial organizada
 * - Barra "Pergunte ou procure algo" → busca.
 * - Faixas de notificação: memória acima de 90% e próximo compromisso.
 * - Tile largo "Tarefas fáceis" → menu de tarefas.
 * - Grade com os apps prioritários (ordem por frequência, limite por tamanho
 *   de bloco) e acesso à gaveta "Outros aplicativos".
 ------------------------------------------------------------------------- */
function proximoCompromisso() {
  const now = agoraMin(), hj = iso(hoje0()), c = [];
  S.remedios.forEach(r => { if (r.hora > now) c.push([hj + hm(r.hora), `${r.nome} hoje às ${hm(r.hora)}`]); });
  S.eventos.forEach(e => {
    if (e.data > hj || (e.data === hj && e.hora > now))
      c.push([e.data + hm(e.hora), `${e.nome} ${e.data === hj ? 'hoje' : 'em ' + dataCurta(e.data)} às ${hm(e.hora)}`]);
  });
  if (!c.length && S.remedios.length) { const r = [...S.remedios].sort((a, b) => a.hora - b.hora)[0]; return `${r.nome} amanhã às ${hm(r.hora)}`; }
  c.sort((a, b) => a[0] < b[0] ? -1 : 1);
  return c[0]?.[1];
}
T.inicio = {
  render(p) {
    const prio = porFreq(S.prio).map(appById), outros = outrosApps();
    const cheia = S.mem.usado / S.mem.total > 0.9, prox = proximoCompromisso();
    return `<div class="corpo inicio">
      <button class="barra-info" data-a="abrirBusca" data-help="info">${icon('lupa')}<span>Pergunte ou procure algo</span><span class="barra-mic">${icon('mic')}</span></button>
      ${p.toast ? `<div class="toast" role="status">${icon('check')}<span>${p.toast}</span></div>` : ''}
      ${cheia ? `<button class="faixa faixa-mem" data-a="irMemoria" data-help="faixa-mem">${icon('aviso')}<span>Memória quase cheia: ${gbF(livreMb())} livres. Toque para liberar espaço</span></button>` : ''}
      ${prox ? `<button class="faixa faixa-ag" data-a="irAgenda" data-help="faixa-ag">${icon('calendario')}<span>Próximo compromisso: ${esc(prox)}</span></button>` : ''}
      <button class="tile tile-largo" style="--c:#00747D" data-a="irTarefas" data-help="tarefas">
        <span class="tl-ics">${icon('relogio')}${icon('calendario')}${icon('memoria')}${icon('ajustes')}</span>
        <span class="tl-txt"><strong>Tarefas fáceis</strong><small>Relógio, agenda, memória e ajustes</small></span></button>
      <div class="grade">${prio.map(tileApp).join('')}</div>
      ${S.pref.trava ? `<div class="selo-trava" data-help="trava">${icon('cadeado')}<span>Blocos travados</span></div>` : ''}
      <button class="linha-outros" data-a="irOutros" data-help="outros">${icon('grade')}<span>Outros aplicativos (${outros.length})</span>${icon('seta')}</button>
    </div>`;
  },
  after(el, p, re) { if (p.toast && !re) { som('ok'); setTimeout(() => { if (ativa(p)) { p.toast = null; $('.toast', el)?.remove(); } }, 5000); } },
};
A.abrirBusca = () => go('busca', {}, 'turnstile');
A.irMemoria = () => go('memoria', {}, 'turnstile');
A.irAgenda = () => go('agenda', {}, 'turnstile');
A.irTarefas = () => go('tarefas', {}, 'turnstile');
A.irOutros = () => go('outros', {}, 'continuum');
A.abrirApp = v => go('app', { id: v }, 'turnstile');

T.outros = {
  render: () => cab('Outros aplicativos') + `<div class="corpo">
    <p class="lead">Aplicativos que você usa pouco ficam guardados aqui.</p>
    <ul class="lista-apps" data-help="outros-lista">${outrosApps().map(a => `<li><button class="linha-app" data-a="abrirApp" data-v="${a.id}">
      <span class="la-ic" style="--c:${a.cor}">${icon(a.ic)}</span><span>${a.nome}</span>${icon('seta')}</button></li>`).join('') || '<li class="vazio-txt">Nenhum aplicativo aqui.</li>'}</ul></div>`,
};

/* -------------------------------------------------------------------------
 * Menu de tarefas facilitadas
 * Ponto de entrada de Relógio, Agenda, Memória, Ajustar a tela e Organizar.
 * Cada item tem descrição de uma linha (o usuário vê o que o celular faz).
 ------------------------------------------------------------------------- */
const itemMenu = (a, ic, cor, t, d, h) => `<button class="tile tile-menu" style="--c:${cor}" data-a="${a}" data-help="${h}">${icon(ic, 'tile-ic')}<span class="tm-txt"><strong>${t}</strong><small>${d}</small></span></button>`;
T.tarefas = {
  render: () => cab('Tarefas fáceis') + `<div class="corpo menu">
    ${itemMenu('irRelogio', 'relogio', '#0050EF', 'Relógio', 'Alarme, timer e cronômetro', 'menu-relogio')}
    ${itemMenu('irAgendaM', 'calendario', '#A20025', 'Agenda', 'Remédios, exames e consultas', 'menu-agenda')}
    ${itemMenu('irMemoriaM', 'memoria', '#825A2C', 'Memória', 'Liberar espaço no celular', 'menu-memoria')}
    <h2 class="secao">Ajustes</h2>
    ${itemMenu('irVisual', 'letra', '#6A00FF', 'Ajustar a tela', 'Tamanho dos blocos, cores e letra', 'menu-visual')}
    ${itemMenu('irOrganizar', 'grade', '#00747D', 'Organizar aplicativos', 'Escolher o que fica na tela inicial', 'menu-organizar')}
  </div>`,
};
A.irRelogio = () => go('relogio', {}, 'turnstile');
A.irAgendaM = () => go('agenda', {}, 'turnstile');
A.irMemoriaM = () => go('memoria', {}, 'turnstile');
A.irVisual = () => go('visual', {}, 'turnstile');
A.irOrganizar = () => go('organizar', {}, 'turnstile');

/* -------------------------------------------------------------------------
 * Relógio: alarme, timer e cronômetro
 * - Alarme: nome (chips + texto), horário só com botões −/+ (sem roleta),
 *   dias da semana. Horário vazio → aviso e realce no campo.
 * - "Falar o alarme": voz simulada que preenche o formulário.
 * - Timer continua contando fora da tela; ao zerar, som + aviso.
 * - Cronômetro: iniciar/pausar/zerar; resultado só com cronômetro pausado.
 ------------------------------------------------------------------------- */
const linhaAlarme = (a, destaque) => `<li class="linha-info ${destaque ? 'destaque' : ''}">${icon('alarme')}<span class="li-txt"><strong>${esc(a.nome)}</strong><small>${diasTxt(a.dias)}</small></span><span class="li-hora">${hm(a.hora)}</span></li>`;
T.relogio = {
  render() {
    const t = S.timer?.ativo;
    return cab('Relógio') + `<div class="corpo">
      <section class="cartao" data-help="rel-alarmes"><h2 class="cartao-tit">Seus alarmes</h2>
        <ul class="lista-info">${S.alarmes.map(a => linhaAlarme(a)).join('') || '<li class="vazio-txt">Nenhum alarme ainda.</li>'}</ul></section>
      <button class="btn grande-op" data-a="relCriar" data-help="rel-criar">${icon('alarme')}<span>Criar alarme</span></button>
      <button class="btn grande-op" data-a="relTimer" data-help="rel-timer">${icon('timer')}<span>Timer (contagem regressiva)${t ? '<small>contando agora</small>' : ''}</span></button>
      <button class="btn grande-op" data-a="relCrono" data-help="rel-crono">${icon('cronometro')}<span>Cronômetro</span></button>
    </div>`;
  },
};
const novoAlarme = () => ({ f: { nome: '', chip: null, hora: null, dias: [] } });
A.relCriar = () => go('alarme', novoAlarme());
A.relTimer = () => S.timer?.ativo ? go('timerRun', {}) : go('timer', { h: 0, m: 0 });
A.relCrono = () => go('crono', {});

const valAlarme = f => f.hora == null ? { texto: 'Falta escolher o horário. Use os botões − e + para marcar a hora.', campos: ['hora'], sels: ['#a-hora'] } : null;
T.alarme = {
  render(p) {
    const f = p.f, err = p.tentou ? valAlarme(f) : null;
    return cab(p.editIdx != null ? 'Editar alarme' : 'Criar alarme') + `<div class="corpo form">
      ${avisoHTML(err?.texto)}
      <button class="btn voz" id="a-voz" data-a="alVoz" data-help="a-voz">${icon('mic')}<span>Falar o alarme</span></button>
      <section class="campo" id="a-nome" data-help="a-nome"><h2 class="campo-tit">Para que é o alarme?</h2>
        <div class="chips">${['Tomar remédio', 'Acordar', 'Exame', 'Outro'].map(c => `<button class="chip ${f.chip === c ? 'sel' : ''}" data-a="alChip" data-v="${c}" aria-pressed="${f.chip === c}">${c}</button>`).join('')}</div>
        <label class="rot-entrada">Nome do alarme<input class="entrada" id="a-nome-in" data-in="alNome" value="${esc(f.nome)}" placeholder="Ex.: Remédio da pressão" autocomplete="off"></label></section>
      <section class="campo ${rc(err, 'hora')}" id="a-hora" data-help="a-hora"><h2 class="campo-tit">Que horas?</h2>${relogioPasso(f.hora, 'alHora')}</section>
      <section class="campo" id="a-dias" data-help="a-dias"><h2 class="campo-tit">Em quais dias?</h2>
        <button class="chip largo ${f.dias.length === 7 ? 'sel' : ''}" data-a="alTodos" aria-pressed="${f.dias.length === 7}">Todos os dias</button>
        <div class="dias">${DIAS_C.map((d, i) => `<button class="chip ${f.dias.includes(i) ? 'sel' : ''}" data-a="alDia" data-v="${i}" aria-pressed="${f.dias.includes(i)}">${d}</button>`).join('')}</div></section>
      <button class="btn pri" id="a-salvar" data-a="alSalvar" data-help="a-salvar">${icon('check')}<span>Salvar alarme</span></button>
    </div>`;
  },
};
A.alChip = v => { const f = atual().p.f; f.chip = v; f.nome = v === 'Outro' ? '' : v; refresh(); if (v === 'Outro') $('#a-nome-in')?.focus(); };
INP.alNome = v => { atual().p.f.nome = v; };
A.alHora = v => { const f = atual().p.f; f.hora = ajustaHora(f.hora, v); refresh(); };
A.alDia = v => { const f = atual().p.f, i = +v; f.dias = f.dias.includes(i) ? f.dias.filter(x => x !== i) : [...f.dias, i]; refresh(); };
A.alTodos = () => { const f = atual().p.f; f.dias = f.dias.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6]; refresh(); };
A.alVoz = async () => {
  const p = atual().p;
  await ouvir('Tomar remédio da pressão às oito da manhã, todos os dias');
  p.f = { nome: 'Tomar remédio da pressão', chip: 'Tomar remédio', hora: 480, dias: [0, 1, 2, 3, 4, 5, 6] };
  if (ativa(p)) refresh('.campo');
};
A.alSalvar = async () => {
  const p = atual().p; p.tentou = true;
  await proc('Programando o alarme…', 800);
  const err = valAlarme(p.f);
  if (err) { refresh(); pulsar(err.sels); return; }
  p.tentou = false;
  const a = { nome: p.f.nome.trim() || 'Alarme', hora: p.f.hora, dias: [...p.f.dias].sort() };
  let idx = p.editIdx;
  if (idx != null) S.alarmes[idx] = a; else { S.alarmes.push(a); idx = S.alarmes.length - 1; }
  go('alarmeOk', { idx }, 'continuum', { substituirDesde: 'alarme' });
};
T.alarmeOk = {
  render(p) {
    const a = S.alarmes[p.idx], outros = S.alarmes.filter((_, i) => i !== p.idx);
    return cab('Alarme criado') + `<div class="corpo centro-topo">
      ${checkHTML()}<h1 class="titulo-g">Alarme setado!</h1>
      <div class="cartao alarme-card" data-help="al-card"><p class="al-hora">${hm(a.hora)}</p><p class="al-nome">${esc(a.nome)}</p><p class="al-dias">${diasTxt(a.dias)}</p></div>
      ${outros.length ? `<section class="cartao"><h2 class="cartao-tit">Outros alarmes</h2><ul class="lista-info">${outros.map(x => linhaAlarme(x)).join('')}</ul></section>` : ''}
      <button class="btn" data-a="alEditar" data-help="al-editar">${icon('ajustes')}<span>Editar alarme</span></button></div>`;
  },
  after(el, p, re) { if (!re) som('ok'); },
};
A.alEditar = () => {
  const { idx } = atual().p, a = S.alarmes[idx];
  const chips = ['Tomar remédio', 'Acordar', 'Exame'];
  go('alarme', { editIdx: idx, f: { nome: a.nome, chip: chips.find(c => c === a.nome) || null, hora: a.hora, dias: [...a.dias] } }, 'volta', { substituirDesde: 'alarmeOk' });
};

/* Timer: contagem regressiva global (S.timer), atualizada em tick(). */
T.timer = {
  render(p) {
    const tot = p.h * 3600 + p.m * 60;
    return cab('Timer (contagem regressiva)') + `<div class="corpo">
      <p class="lead">Escolha quanto tempo você quer contar. Quando acabar, o celular avisa com um som.</p>
      <section class="campo" id="t-tempo" data-help="tm-tempo">
        <output class="hora-visor">${p.h} h ${pad(p.m)} min</output>
        <div class="hora-grupos">
          <div class="hg"><span>Horas</span><div class="hg-bts"><button class="st-bt" data-a="tmAjuste" data-v="h-" aria-label="Menos uma hora">${icon('menos')}</button><button class="st-bt" data-a="tmAjuste" data-v="h+" aria-label="Mais uma hora">${icon('mais')}</button></div></div>
          <div class="hg"><span>Minutos</span><div class="hg-bts"><button class="st-bt" data-a="tmAjuste" data-v="m-" aria-label="Menos um minuto">${icon('menos')}</button><button class="st-bt" data-a="tmAjuste" data-v="m+" aria-label="Mais um minuto">${icon('mais')}</button></div></div>
        </div></section>
      <button class="btn pri" data-a="tmIniciar" data-help="tm-iniciar" ${tot ? '' : 'disabled'}>${icon('timer')}<span>Iniciar</span></button>
    </div>`;
  },
};
A.tmAjuste = v => {
  const p = atual().p;
  if (v === 'h+') p.h = (p.h + 1) % 24; if (v === 'h-') p.h = (p.h + 23) % 24;
  if (v === 'm+') p.m = (p.m + 1) % 60; if (v === 'm-') p.m = (p.m + 59) % 60;
  refresh();
};
A.tmIniciar = async () => {
  const p = atual().p, tot = (p.h * 3600 + p.m * 60) * 1000; if (!tot) return;
  await proc('Iniciando a contagem…', 700);
  S.timer = { total: tot, fim: Date.now() + tot, ativo: true, esgotou: false };
  go('timerRun', {});
};
const CIRC = 2 * Math.PI * 88;
function restTimer() { return S.timer ? Math.max(0, S.timer.fim - Date.now()) : 0; }
function fmtRest(ms) { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s % 60); }
T.timerRun = {
  render() {
    const t = S.timer, r = restTimer(), fim = !t || t.esgotou;
    return cab('Timer') + `<div class="corpo centro-topo">
      <div class="anel" data-help="tm-anel"><svg viewBox="0 0 200 200"><circle class="anel-fundo" cx="100" cy="100" r="88"/>
        <circle class="anel-prog" id="t-anel" cx="100" cy="100" r="88" stroke-dasharray="${CIRC}" stroke-dashoffset="${t ? CIRC * (1 - r / t.total) : CIRC}"/></svg>
        <div class="anel-txt"><output id="t-rest">${fim ? '00:00' : fmtRest(r)}</output><small>${fim ? '' : 'tempo restante'}</small></div></div>
      <p class="titulo-g ${fim ? '' : 'oculto'}" id="t-fim" role="status">${fim ? 'Tempo esgotado!' : ''}</p>
      ${fim ? '' : '<p class="lead centro">Pode sair desta tela: o timer continua contando.</p>'}
    </div>`;
  },
};

/* Cronômetro: tempo acumulado + início da volta atual. */
const cronoMs = () => S.crono.acum + (S.crono.ini ? Date.now() - S.crono.ini : 0);
function fmtCrono(ms) { const t = Math.floor(ms / 100), d = t % 10, s = Math.floor(t / 10) % 60, m = Math.floor(t / 600); return `${pad(m)}:${pad(s)},${d}`; }
function fmtCronoLongo(ms) { const t = Math.floor(ms / 100), d = t % 10, s = Math.floor(t / 10) % 60, m = Math.floor(t / 600); return (m ? `${m} min ` : '') + `${s},${d} s`; }
T.crono = {
  render() {
    const ms = cronoMs(), rod = !!S.crono.ini;
    return cab('Cronômetro') + `<div class="corpo">
      <output class="crono-visor" id="c-visor" data-help="cr-visor">${fmtCrono(ms)}</output>
      <div class="crono-bts" data-help="cr-botoes">
        <button class="btn ${rod ? '' : 'pri'}" data-a="crToggle">${rod ? 'Pausar' : ms ? 'Continuar' : 'Iniciar'}</button>
        <button class="btn" data-a="crZerar" ${ms && !rod ? '' : 'disabled'}>Zerar</button></div>
      <button class="btn ok" data-a="crResultado" data-help="cr-resultado" ${ms && !rod ? '' : 'disabled'}>${icon('check')}<span>Ver resultado</span></button>
    </div>`;
  },
};
A.crToggle = () => { const c = S.crono; if (c.ini) { c.acum += Date.now() - c.ini; c.ini = null; } else c.ini = Date.now(); refresh(); };
A.crZerar = () => { S.crono = { acum: 0, ini: null }; refresh(); };
A.crResultado = async () => { await proc('Calculando…', 700); go('cronoRes', { ms: S.crono.acum }); };
T.cronoRes = {
  render: p => cab('Resultado') + `<div class="corpo centro-topo">
    <div class="tut-ic">${icon('cronometro')}</div>
    <p class="lead">Você marcou</p><p class="resultado-g">${fmtCronoLongo(p.ms)}</p></div>`,
};

/* -------------------------------------------------------------------------
 * Agenda (remédios, exames e consultas)
 * - Tela "hoje" com os remédios do dia (✓ nos horários que já passaram).
 * - Formulário na ordem: tipo → nome → dia → horário → recorrência.
 * - Nada é salvo sem passar por "Revisar e confirmar".
 * - Voz simulada preenche tudo e vai direto para a revisão.
 * - "Ver agenda completa" falha de verdade quando navigator.onLine é false.
 * - Após salvar, Voltar não retorna à revisão (substituirDesde).
 ------------------------------------------------------------------------- */
T.agenda = {
  render(p) {
    const now = agoraMin(), hj = iso(hoje0());
    const evHoje = S.eventos.filter(e => e.data === hj);
    return cab('Agenda') + `<div class="corpo">
      ${avisoHTML(p.erro ? 'Não consegui falar com a Google Agenda. Confira se há internet e tente de novo.' : '')}
      <section class="cartao" data-help="ag-hoje"><h2 class="cartao-tit">${dataExtenso(hj)}</h2>
        <ul class="lista-info">${[...S.remedios].sort((a, b) => a.hora - b.hora).map(r => `<li class="linha-info ${r.hora <= now ? 'passou' : ''}">${icon('remedio')}
          <span class="li-txt"><strong>${esc(r.nome)}</strong><small>${r.hora <= now ? '✓ já passou' : 'ainda vai tomar'}</small></span><span class="li-hora">${hm(r.hora)}</span></li>`).join('')}
        ${evHoje.map(e => `<li class="linha-info">${icon(TIPOS[e.tipo][1])}<span class="li-txt"><strong>${esc(e.nome)}</strong><small>${TIPOS[e.tipo][0]}</small></span><span class="li-hora">${hm(e.hora)}</span></li>`).join('')}</ul></section>
      <button class="btn pri grande-op" id="ag-add" data-a="agAdd" data-help="ag-add">${icon('mais')}<span>Adicionar remédio, exame ou consulta</span></button>
      <button class="btn grande-op ${p.erro ? 'realce' : ''}" id="ag-ver" data-a="agVer" data-help="ag-ver">${icon('calendario')}<span>Ver agenda completa</span></button>
    </div>`;
  },
};
const novoEvento = () => ({ f: { tipo: null, nome: '', data: null, hora: null, rec: 'nao' } });
A.agAdd = () => go('evento', novoEvento());
A.agVer = async () => {
  const p = atual().p;
  await proc('Conectando à Google Agenda…', 1000);
  if (!navigator.onLine) { p.erro = true; refresh(); pulsar(['#ag-ver']); return; }
  p.erro = false;
  go('agendaTodos', {});
};

function valEvento(f) {
  const falta = [], campos = [];
  if (!f.nome.trim()) { falta.push('o nome'); campos.push('nome'); }
  if (!f.data) { falta.push('o dia'); campos.push('data'); }
  if (f.hora == null) { falta.push('o horário'); campos.push('hora'); }
  if (!falta.length) return null;
  const lista = falta.length > 1 ? falta.slice(0, -1).join(', ') + ' e ' + falta[falta.length - 1] : falta[0];
  return { texto: `Falta preencher ${lista}. Os campos que faltam estão marcados em amarelo.`, campos, sels: campos.map(c => '#f-' + c) };
}
T.evento = {
  render(p) {
    const f = p.f, err = p.tentou ? valEvento(f) : null;
    return cab('Novo compromisso') + `<div class="corpo form">
      ${avisoHTML(err?.texto)}
      <button class="btn voz" id="f-voz" data-a="evVoz" data-help="f-voz">${icon('mic')}<span>Falar o compromisso</span></button>
      <section class="campo" id="f-tipo" data-help="f-tipo"><h2 class="campo-tit">1. O que você quer marcar?</h2>
        <div class="chips tipos">${Object.entries(TIPOS).map(([k, [n, ic]]) => `<button class="chip chip-ic ${f.tipo === k ? 'sel' : ''}" data-a="evTipo" data-v="${k}" aria-pressed="${f.tipo === k}">${icon(ic)}<span>${n}</span></button>`).join('')}</div></section>
      <section class="campo ${rc(err, 'nome')}" id="f-nome" data-help="f-nome"><h2 class="campo-tit">2. ${PERG_NOME[f.tipo || 'outro']}</h2>
        <p class="dica-peq">Esse nome aparece na sua agenda e no aviso.</p>
        <input class="entrada" data-in="evNome" aria-label="${PERG_NOME[f.tipo || 'outro']}" value="${esc(f.nome)}" placeholder="${PLACE[f.tipo || 'exame']}" autocomplete="off">
        ${SUG_NOME[f.tipo || 'outro'].length ? `<div class="chips" id="f-sug">${SUG_NOME[f.tipo].map(s => `<button class="chip sug-chip ${f.nome === s ? 'sel' : ''}" data-a="evSug" data-v="${s}" aria-pressed="${f.nome === s}">${s}</button>`).join('')}</div>` : ''}</section>
      <section class="campo ${rc(err, 'data')}" id="f-data" data-help="f-data"><h2 class="campo-tit">3. Que dia?</h2>
        <div class="chips">${[['hoje', 'Hoje', iso(hoje0())], ['amanha', 'Amanhã', iso(somaDias(hoje0(), 1))]].map(([v, n, d]) => `<button class="chip ${f.data === d ? 'sel' : ''}" data-a="evData" data-v="${v}">${n}</button>`).join('')}</div>
        <div class="dia-passo"><button class="st-bt" data-a="evData" data-v="-1" aria-label="Dia anterior" ${!f.data || f.data <= iso(hoje0()) ? 'disabled' : ''}>${icon('voltar')}</button>
          <output class="dia-visor ${f.data ? '' : 'vazio'}">${f.data ? dataExtenso(f.data) : 'Escolha o dia'}</output>
          <button class="st-bt" data-a="evData" data-v="+1" aria-label="Próximo dia">${icon('seta')}</button></div></section>
      <section class="campo ${rc(err, 'hora')}" id="f-hora" data-help="f-hora"><h2 class="campo-tit">4. Que horas?</h2>${relogioPasso(f.hora, 'evHora')}</section>
      <section class="campo" id="f-rec" data-help="f-rec"><h2 class="campo-tit">5. Repete?</h2>
        <div class="chips">${Object.entries(REC).map(([k, n]) => `<button class="chip ${f.rec === k ? 'sel' : ''}" data-a="evRec" data-v="${k}" aria-pressed="${f.rec === k}">${n}</button>`).join('')}</div></section>
      <button class="btn pri" id="f-revisar" data-a="evRevisar" data-help="f-revisar">${icon('check')}<span>Revisar</span></button>
    </div>`;
  },
};
A.evTipo = v => { atual().p.f.tipo = v; refresh(); };
A.evSug = v => { atual().p.f.nome = v; refresh(); };
// Digitar à mão desmarca a sugestão (sem refresh, para não perder o foco do campo).
INP.evNome = v => {
  atual().p.f.nome = v;
  $$('.sug-chip', telaAtual()).forEach(b => { const s = b.dataset.v === v; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); });
};
A.evData = v => {
  const f = atual().p.f, hj = iso(hoje0());
  if (v === 'hoje') f.data = hj;
  else if (v === 'amanha') f.data = iso(somaDias(hoje0(), 1));
  else { const n = f.data ? iso(somaDias(deIso(f.data), +v)) : hj; f.data = n < hj ? hj : n; }
  refresh();
};
A.evHora = v => { const f = atual().p.f; f.hora = ajustaHora(f.hora, v); refresh(); };
A.evRec = v => { atual().p.f.rec = v; refresh(); };
A.evVoz = async () => {
  const p = atual().p;
  await ouvir('Exame de sangue na quinta-feira às sete e meia da manhã');
  p.f = { tipo: 'exame', nome: 'Exame de sangue', data: proxQuinta(), hora: 450, rec: 'nao' };
  p.tentou = false;
  if (ativa(p)) go('eventoRev', { f: p.f });
};
A.evRevisar = async () => {
  const p = atual().p; p.tentou = true;
  await proc('Conferindo…', 700);
  const err = valEvento(p.f);
  if (err) { refresh(); pulsar(err.sels); return; }
  p.tentou = false;
  go('eventoRev', { f: p.f });
};
T.eventoRev = {
  render(p) {
    const f = p.f, tipo = f.tipo || 'outro';
    const linha = (ic, r, v) => `<div class="rev-linha">${icon(ic)}<div><small>${r}</small><strong>${v}</strong></div></div>`;
    return cab('Revisar e confirmar') + `<div class="corpo">
      <h2 class="titulo-g">Está tudo certo?</h2>
      <div class="cartao rev" data-help="ev-resumo">
        ${linha(TIPOS[tipo][1], 'O quê', TIPOS[tipo][0])}${linha('lista', 'Nome', esc(f.nome))}
        ${linha('calendario', 'Dia', dataExtenso(f.data))}${linha('relogio', 'Horário', hm(f.hora))}${linha('virar', 'Repete', REC[f.rec])}</div>
      <div class="acoes-fixas">
        <button class="btn ok" id="ev-confirmar" data-a="evConfirmar" data-help="ev-confirmar">${icon('check')}<span>Confirmar</span></button>
        <button class="btn" data-a="voltar" data-help="ev-corrigir">${icon('ajustes')}<span>Corrigir alguma coisa</span></button></div>
    </div>`;
  },
};
A.evConfirmar = async () => {
  const f = { ...atual().p.f }; f.tipo = f.tipo || 'outro'; f.nome = f.nome.trim();
  await proc('Salvando na sua agenda…', 1000);
  let destaque;
  if (f.tipo === 'remedio' && f.rec === 'dia') { S.remedios.push({ nome: f.nome, hora: f.hora }); destaque = 'r:' + f.nome; }
  else { const id = S.seq++; S.eventos.push({ id, ...f }); destaque = id; }
  go('eventoOk', { f, destaque }, 'continuum', { substituirDesde: 'evento' });
};
T.eventoOk = {
  render(p) {
    const f = p.f;
    const msg = f.tipo === 'remedio' ? 'Tudo certo! Avisaremos você na hora de tomar.'
      : `Tudo certo! Avisaremos você na véspera ${f.tipo === 'exame' ? 'do seu exame' : f.tipo === 'consulta' ? 'da sua consulta' : 'do seu compromisso'}.`;
    return cab('Compromisso salvo') + `<div class="corpo centro-topo">
      ${checkHTML()}<p class="titulo-g centro" role="status">${msg}</p>
      <div class="cartao"><p class="al-nome">${esc(f.nome)}</p><p class="al-dias">${dataExtenso(f.data)} às ${hm(f.hora)}</p></div>
      <button class="btn pri" data-a="evVerAgenda" data-help="ev-ok-ver">${icon('calendario')}<span>Ver agenda completa</span></button></div>`;
  },
  after(el, p, re) { if (!re) som('ok'); },
};
A.evVerAgenda = async () => { const p = atual().p; await proc('Abrindo sua agenda…', 700); go('agendaTodos', { destaque: p.destaque }); };
T.agendaTodos = {
  render(p) {
    const evs = [...S.eventos].sort((a, b) => (a.data + hm(a.hora)) < (b.data + hm(b.hora)) ? -1 : 1);
    return cab('Agenda completa') + `<div class="corpo">
      <section class="cartao" data-help="ag-todos-dias"><h2 class="cartao-tit">Todos os dias</h2><ul class="lista-info">
        ${[...S.remedios].sort((a, b) => a.hora - b.hora).map(r => { const d = p.destaque === 'r:' + r.nome; return `<li class="linha-info ${d ? 'destaque' : ''}">${icon('remedio')}<span class="li-txt"><strong>${esc(r.nome)}</strong>${d ? '<span class="selo selo-novo">Novo</span>' : ''}</span><span class="li-hora">${hm(r.hora)}</span></li>`; }).join('')}</ul></section>
      <section class="cartao" data-help="ag-lista"><h2 class="cartao-tit">Compromissos marcados</h2><ul class="lista-info">
        ${evs.map(e => { const d = p.destaque === e.id; return `<li class="linha-info ${d ? 'destaque' : ''}">${icon(TIPOS[e.tipo][1])}<span class="li-txt"><strong>${esc(e.nome)}</strong><small>${dataExtenso(e.data)}${e.rec !== 'nao' ? ' · ' + REC[e.rec].toLowerCase() : ''}</small>${d ? '<span class="selo selo-novo">Novo</span>' : ''}</span><span class="li-hora">${hm(e.hora)}</span></li>`; }).join('') || '<li class="vazio-txt">Nenhum compromisso marcado.</li>'}</ul></section>
    </div>`;
  },
};

/* -------------------------------------------------------------------------
 * Memória: resumo, limpeza rápida e limpeza por categoria
 * - Itens sugeridos já vêm marcados; Manter (verde) / Excluir (vermelho) por item.
 * - Filtros por tipo e ordenação por tamanho ou por último acesso.
 * - Itens vão para a lixeira temporária e são revisados antes de excluir.
 * - Bloqueios: app do Banco (permissão negada) e vídeo em uso no WhatsApp.
 * - Caminho mínimo pela faixa da tela inicial: 4 toques.
 ------------------------------------------------------------------------- */
T.memoria = {
  render: () => cab('Memória do celular') + `<div class="corpo">
    <section class="cartao" id="m-barra" data-help="m-barra">${barraMem(S.mem.usado, S.mem.total)}</section>
    <button class="btn grande-op op-desc" id="m-rapida" data-a="memRapida" data-help="m-rapida">${icon('lixeira')}<span><strong>Limpeza rápida</strong><small>Apaga arquivos temporários que não fazem falta</small></span></button>
    <button class="btn grande-op op-desc" id="m-categoria" data-a="memCategoria" data-help="m-categoria">${icon('pasta')}<span><strong>Limpeza por categoria</strong><small>Fotos, vídeos, cópias repetidas e aplicativos</small></span></button>
  </div>`,
};
A.memRapida = () => go('limpRapida', {});
A.memCategoria = () => go('limpCat', { filtro: 'todos', ordem: 'tamanho', dec: Object.fromEntries(S.arquivos.map(a => [a.id, a.sug ? 'excluir' : 'manter'])) });

const valRapida = p => p.marc?.t5 && S.temp.some(t => t.id === 't5')
  ? { texto: 'O app Banco não permite apagar os arquivos dele. Desmarque esse item.', campos: ['t5'], sels: ['#rap-t5'] } : null;
T.limpRapida = {
  render(p) {
    if (!p.ok) return cab('Limpeza rápida') + `<div class="corpo"><p class="lead centro analisando">Analisando…</p></div>`;
    const err = p.tentou ? valRapida(p) : null;
    const sel = S.temp.filter(t => p.marc[t.id]), tot = sel.reduce((s, t) => s + t.mb, 0);
    return cab('Limpeza rápida') + `<div class="corpo">
      ${avisoHTML(err?.texto)}
      <p class="lead">Encontrei estes arquivos temporários. Os marcados podem ser apagados sem problema.</p>
      <ul class="lista-check" data-help="rap-lista">${S.temp.map(t => `<li><button class="item-check ${p.marc[t.id] ? 'marc' : ''} ${rc(err, t.id)}" id="rap-${t.id}" data-a="rapToggle" data-v="${t.id}" role="checkbox" aria-checked="${!!p.marc[t.id]}">
        <span class="caixa">${p.marc[t.id] ? icon('check') : ''}</span>${icon(t.ic)}<span class="ic-txt"><strong>${t.nome}</strong><small>${gb(t.mb)}</small></span></button></li>`).join('') || '<li class="vazio-txt">Nenhum arquivo temporário encontrado.</li>'}</ul>
      <button class="btn pri" data-a="rapConfirmar" data-help="rap-confirmar" ${sel.length ? '' : 'disabled'}>${icon('lixeira')}<span>Confirmar (${sel.length} ${sel.length === 1 ? 'item' : 'itens'}, ${gb(tot)})</span></button>
    </div>`;
  },
  async after(el, p, re) {
    if (re || p.ok) return;
    await proc('Analisando arquivos temporários…', 1300);
    p.ok = true; p.marc = Object.fromEntries(S.temp.map(t => [t.id, t.marc]));
    if (ativa(p)) refresh('.lista-check');
  },
};
A.rapToggle = v => { const p = atual().p; p.marc[v] = !p.marc[v]; refresh(); };
A.rapConfirmar = async () => {
  const p = atual().p; p.tentou = true;
  await proc('Conferindo…', 800);
  const err = valRapida(p);
  if (err) { refresh(); pulsar(err.sels); return; }
  p.tentou = false;
  S.lixeira = S.temp.filter(t => p.marc[t.id]).map(t => t.id);
  go('limpRapidaConf', { origem: 'limpRapida' });
};
function telaLixeira(titulo, p) {
  const itens = [...S.temp, ...S.arquivos].filter(x => S.lixeira.includes(x.id));
  const tot = itens.reduce((s, x) => s + x.mb, 0);
  return cab(titulo) + `<div class="corpo">
    <p class="lead">Estes itens estão na lixeira temporária. Confira antes de excluir de vez.</p>
    <ul class="lista-info cartao" data-help="lixeira">${itens.map(x => `<li class="linha-info">${icon(x.ic || ({ video: 'video', foto: 'foto', app: 'app' })[x.tipo])}<span class="li-txt"><strong>${esc(x.nome)}</strong></span><span class="li-hora">${gb(x.mb)}</span></li>`).join('')}</ul>
    <p class="total">Total: <strong>${gb(tot)}</strong></p>
    <button class="btn perigo" data-a="lixExcluir" data-v="${p.origem}" data-help="lix-excluir">${icon('lixeira')}<span>Excluir itens</span></button>
    <button class="btn" data-a="lixEditar" data-help="lix-editar">${icon('ajustes')}<span>Mudar itens</span></button></div>`;
}
T.limpRapidaConf = { render: p => telaLixeira('Confirmação de limpeza', p) };
T.limpCatRev = { render: p => telaLixeira('Revisar seleção', p) };
A.lixEditar = () => { S.lixeira = []; voltar(); };
A.lixExcluir = async origem => {
  const ids = [...S.lixeira], itens = [...S.temp, ...S.arquivos].filter(x => ids.includes(x.id));
  const mb = itens.reduce((s, x) => s + x.mb, 0), antes = S.mem.usado;
  await proc('Excluindo…', 1100);
  S.mem.usado -= mb;
  S.temp = S.temp.filter(x => !ids.includes(x.id));
  S.arquivos = S.arquivos.filter(x => !ids.includes(x.id));
  S.lixeira = [];
  go('limpRes', { qtd: itens.length, mb, antes }, 'continuum', { substituirDesde: origem });
};

const TIPO_IC = { video: 'video', foto: 'foto', app: 'app' };
const valCat = p => p.dec.a7 === 'excluir' && S.arquivos.some(a => a.id === 'a7')
  ? { texto: 'Esse vídeo está sendo enviado pelo WhatsApp agora. Marque Manter ou espere terminar.', campos: ['a7'], sels: ['#arq-a7'] } : null;
T.limpCat = {
  render(p) {
    const err = p.tentou ? valCat(p) : null;
    const filtros = { todos: 'Todos', foto: 'Fotos', video: 'Vídeos', dup: 'Duplicados', app: 'Aplicativos' };
    let lista = S.arquivos.filter(a => p.filtro === 'todos' || (p.filtro === 'dup' ? a.dup : a.tipo === p.filtro));
    lista = [...lista].sort(p.ordem === 'tamanho' ? (a, b) => b.mb - a.mb : (a, b) => (b.dias ?? -1) - (a.dias ?? -1));
    const sel = S.arquivos.filter(a => p.dec[a.id] === 'excluir'), tot = sel.reduce((s, a) => s + a.mb, 0);
    return cab('Limpeza por categoria') + `<div class="corpo">
      ${avisoHTML(err?.texto)}
      <p class="dica">${icon('check')}<span>Já marquei sugestões para você. Confira e mude se quiser.</span></p>
      <div class="chips rolar" data-help="cat-filtros" role="group" aria-label="Mostrar">${Object.entries(filtros).map(([k, n]) => `<button class="chip ${p.filtro === k ? 'sel' : ''}" data-a="catFiltro" data-v="${k}" aria-pressed="${p.filtro === k}">${n}</button>`).join('')}</div>
      <div class="chips" data-help="cat-ordem" role="group" aria-label="Ordenar">${[['tamanho', 'Maiores primeiro'], ['acesso', 'Usados há mais tempo']].map(([k, n]) => `<button class="chip ${p.ordem === k ? 'sel' : ''}" data-a="catOrdem" data-v="${k}" aria-pressed="${p.ordem === k}">${n}</button>`).join('')}</div>
      <ul class="lista-arq">${lista.map((a, i) => {
        const d = p.dec[a.id], meta = [gb(a.mb), usoTxt(a)].filter(Boolean).join(' · ');
        return `<li class="arq ${rc(err, a.id)}" id="arq-${a.id}" ${i === 0 ? 'data-help="cat-item"' : ''}>
          <div class="arq-info">${icon(TIPO_IC[a.tipo])}<div><strong>${esc(a.nome)}</strong><small>${meta}</small>${a.dup ? '<span class="selo selo-aviso">Cópia repetida</span>' : ''}${a.emUso ? '<span class="selo selo-aviso">Em uso</span>' : ''}</div></div>
          <div class="arq-bts"><button class="bt-manter ${d === 'manter' ? 'sel' : ''}" data-a="catDec" data-v="${a.id}:manter" aria-pressed="${d === 'manter'}">${d === 'manter' ? icon('check') : ''}Manter</button>
          <button class="bt-excluir ${d === 'excluir' ? 'sel' : ''}" data-a="catDec" data-v="${a.id}:excluir" aria-pressed="${d === 'excluir'}">${d === 'excluir' ? icon('check') : ''}Excluir</button></div></li>`;
      }).join('') || '<li class="vazio-txt">Nada nesta categoria.</li>'}</ul>
      <button class="btn pri" id="cat-confirmar" data-a="catConfirmar" data-help="cat-confirmar" ${sel.length ? '' : 'disabled'}>${icon('lixeira')}<span>Confirmar (${sel.length} ${sel.length === 1 ? 'item' : 'itens'}, ${gb(tot)})</span></button>
    </div>`;
  },
};
A.catFiltro = v => { atual().p.filtro = v; refresh('.lista-arq'); };
A.catOrdem = v => { atual().p.ordem = v; refresh('.lista-arq'); };
A.catDec = v => { const [id, d] = v.split(':'); atual().p.dec[id] = d; refresh(); };
A.catConfirmar = async () => {
  const p = atual().p; p.tentou = true;
  await proc('Conferindo…', 800);
  const err = valCat(p);
  if (err) { if (p.filtro !== 'todos' && p.filtro !== 'video') p.filtro = 'todos'; refresh(); pulsar(err.sels); return; }
  p.tentou = false;
  S.lixeira = S.arquivos.filter(a => p.dec[a.id] === 'excluir').map(a => a.id);
  go('limpCatRev', { origem: 'limpCat' });
};
T.limpRes = {
  render(p) {
    return cab('Resultado da limpeza') + `<div class="corpo centro-topo">
      ${checkHTML()}<h1 class="titulo-g">Limpeza concluída!</h1>
      <section class="cartao" data-help="m-barra">${barraMem(p.antes, S.mem.total)}</section>
      <p class="lead centro" role="status">${p.qtd} ${p.qtd === 1 ? 'item removido' : 'itens removidos'} · ${gb(p.mb)} liberados · agora <strong>${gbF(livreMb())} livres</strong></p>
      <button class="btn pri" data-a="resResumo" data-help="res-resumo">${icon('memoria')}<span>Ver resumo da memória</span></button></div>`;
  },
  after(el, p, re) {
    if (re) return;
    som('ok');
    const novo = barraMem(S.mem.usado, S.mem.total);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const fill = $('.mem-fill', el); if (!fill) return;
      fill.style.width = (S.mem.usado / S.mem.total * 100) + '%';
      setTimeout(() => { const c = $('.cartao', el); if (c && ativa(p)) c.innerHTML = novo; }, RM.matches ? 0 : 1300);
    }));
  },
};
A.resResumo = async () => { await proc('Analisando a memória…', 900); go('memoria', {}, 'continuum', { substituirDesde: 'memoria' }); };

/* -------------------------------------------------------------------------
 * Ajustar a tela: ajuste guiado e ajuste de um item
 * - Guiado: 3 comparações com duas amostras lado a lado (blocos, cores,
 *   letra). Toque fora das amostras → aviso e realce.
 * - Pré-visualização com teste de toque antes de aplicar.
 * - Individual (só com perfil criado): um parâmetro por vez; letra muito
 *   grande + blocos pequenos é bloqueado.
 * - aplicarVisual() troca o tema e move para "Outros" o que exceder o limite.
 ------------------------------------------------------------------------- */
T.visual = {
  render: () => cab('Ajustar a tela') + `<div class="corpo">
    <section class="cartao" id="v-atual" data-help="v-atual"><h2 class="cartao-tit">Como está agora</h2>
      <dl class="prefs">${PARAMS.map(([k, n, ic]) => `<div>${icon(ic)}<dt>${n}</dt><dd>${NOMES[k][S.pref[k]]}</dd></div>`).join('')}</dl></section>
    <button class="btn pri grande-op op-desc" id="v-guiado" data-a="visGuiado" data-help="v-guiado">${icon('grade')}<span><strong>Ajuste guiado</strong><small>Compare duas opções lado a lado e escolha a melhor</small></span></button>
    <button class="btn grande-op op-desc" id="v-individual" data-a="visIndividual" data-help="v-individual" ${S.perfil ? '' : 'disabled'}>${icon('ajustes')}<span><strong>Mudar um item específico</strong><small>${S.perfil ? 'Blocos, cores, letra ou trava' : 'Disponível depois do ajuste guiado'}</small></span></button>
  </div>`,
};
const novoGuiado = onb => ({ onb, etapa: 0, sel: {}, esc: { ...S.pref } });
A.visGuiado = () => go('guiado', novoGuiado(false));
A.visIndividual = () => { if (S.perfil) go('individual', { param: null, esc: { ...S.pref } }); };

const CMP = [
  { k: 'blocos', perg: 'Você prefere ícones pequenos ou ícones grandes com texto?', ops: [['pequeno', 'Ícones pequenos'], ['grande', 'Ícones grandes com texto']] },
  { k: 'contraste', perg: 'Qual combinação de cores você lê melhor?', ops: [['padrao', 'Cores normais'], ['amarelo', 'Amarelo sobre preto']] },
  { k: 'fs', perg: 'Qual tamanho de letra é mais confortável?', ops: [['normal', 'Letra normal'], ['grande', 'Letra grande']] },
];
function amostra(c, pref) {
  if (c.k === 'blocos') {
    const ids = pref.blocos === 'pequeno' ? ['telefone', 'camera', 'whatsapp', 'galeria', 'contatos', 'youtube', 'sms', 'google'] : ['telefone', 'camera', 'whatsapp', 'galeria'];
    return `<div class="tema am-tema" ${temaAttr(pref, 0.62)}><div class="grade">${ids.map(id => tileMini(appById(id))).join('')}</div></div>`;
  }
  if (c.k === 'contraste') return `<div class="tema am-tema" ${temaAttr({ ...pref, blocos: 'grande' }, 0.8)}>
    <div class="grade">${tileMini(appById('telefone'))}${tileMini(appById('whatsapp'))}</div><p class="am-txt">Remédio da pressão às 08:00</p></div>`;
  return `<div class="tema am-tema" ${temaAttr(pref)}><p class="am-txt-g">Remédio da pressão</p><p class="am-txt">Hoje às 08:00</p></div>`;
}
T.guiado = {
  render(p) {
    const c = CMP[p.etapa];
    return cab(p.onb ? 'Vamos deixar a tela do seu jeito' : 'Ajuste guiado', { semVoltar: p.onb }) + `<div class="corpo">
      <p class="progresso-txt">${p.etapa + 1} de 3</p><div class="barra-prog"><i style="width:${(p.etapa + 1) / 3 * 100}%"></i></div>
      <div class="aviso-slot"></div>
      <div class="laco"><h2 class="pergunta">${c.perg}</h2>
      <div class="amostras" data-help="amostra">${c.ops.map(([v, n]) => {
        const sel = p.sel[c.k] === v;
        return `<button class="amostra ${sel ? 'sel' : ''}" data-a="amostra" data-v="${v}" aria-pressed="${sel}">${amostra(c, { ...p.esc, [c.k]: v })}
          <span class="am-rot">${sel ? icon('check') : ''}${n}</span></button>`;
      }).join('')}</div></div>
      ${p.etapa === 2 && p.sel.fs ? `<button class="btn pri" data-a="guiConfirmar" data-help="guiado-confirmar">${icon('check')}<span>Confirmar opções de maior conforto</span></button>` : ''}
      <p class="dica-peq">Toque dentro da opção que você enxerga melhor.</p>
    </div>`;
  },
  fora() { avisoTemp('Toque dentro de uma das duas opções.', ['.amostra']); },
};
A.amostra = async v => {
  const p = atual().p, c = CMP[p.etapa];
  p.sel[c.k] = v; p.esc[c.k] = v; refresh();
  if (p.etapa < 2) { await anim(450); if (ativa(p) && p.sel[c.k] === v && CMP[p.etapa] === c) { p.etapa++; refresh('.laco'); } }
};
A.guiConfirmar = async () => {
  const p = atual().p;
  await proc('Conferindo suas escolhas…', 800);
  go('guiadoPrev', { onb: p.onb, esc: { ...p.esc, trava: true } });
};
T.guiadoPrev = {
  render: p => cab('Veja como vai ficar') + `<div class="corpo">
    <p class="lead">Esta é a sua tela inicial com as escolhas que você fez.</p>
    <p class="teste-msg" role="status" data-help="prev-teste">${p.toque ? `${icon('check')}<span>Toque reconhecido em ${p.toque}</span>` : `<span>Teste: toque em um bloco</span>`}</p>
    ${miniInicio(p.esc, { teste: true })}
    <div class="acoes-fixas">
      <button class="btn pri" data-a="aplicarGuiado" data-help="aplicar">${icon('check')}<span>Aplicar na tela inicial</span></button>
      <button class="btn" data-a="voltar">${icon('voltar')}<span>Mudar minhas escolhas</span></button></div></div>`,
};
A.testeToque = v => { atual().p.toque = v; refresh(); };
A.aplicarGuiado = () => { const p = atual().p; aplicarVisual(p.esc, p.onb, 'guiado'); };
async function aplicarVisual(esc, onb, origem) {
  await proc('Aplicando…', 1000);
  S.pref = { ...esc }; S.perfil = true;
  const movidos = [];
  const lim = limite();
  if (S.prio.length > lim) {
    const ord = porFreq(S.prio);
    const manter = ord.slice(0, lim);
    if (!manter.includes('telefone') && S.prio.includes('telefone')) { manter.pop(); manter.push('telefone'); }
    ord.filter(id => !manter.includes(id)).forEach(id => movidos.push(appById(id).nome));
    S.prio = manter;
  }
  aplicarTema();
  go('visualRes', { onb, movidos }, 'continuum', { substituirDesde: origem });
}
T.visualRes = {
  render: p => cab('Pronto!', { semVoltar: p.onb }) + `<div class="corpo centro-topo">
    ${checkHTML()}<h1 class="titulo-g" role="status">Layout fixado e aplicado</h1>
    <dl class="prefs cartao">${PARAMS.map(([k, n, ic]) => `<div>${icon(ic)}<dt>${n}</dt><dd>${NOMES[k][S.pref[k]]}</dd></div>`).join('')}</dl>
    ${p.movidos?.length ? `<p class="dica">${icon('aviso')}<span>Com blocos maiores cabem menos aplicativos. Foram para "Outros aplicativos": ${p.movidos.join(', ')}.</span></p>` : ''}
    ${miniInicio(S.pref, { k: 0.7 })}
    <div class="acoes-fixas">${p.onb ? `<button class="btn pri" data-a="resOnb">${icon('seta')}<span>Continuar: escolher aplicativos</span></button>`
      : `<button class="btn pri" data-a="resInicio">${icon('inicio')}<span>Ver tela inicial</span></button>`}</div></div>`,
  after(el, p, re) { if (!re) som('ok'); },
};
A.resOnb = () => go('triagem', novaTriagem(true), 'turnstile', { raiz: true });
A.resInicio = () => irInicio();

T.individual = {
  render(p) {
    if (!p.param) return cab('Mudar um item') + `<div class="corpo">
      <p class="lead">Qual item você quer mudar?</p>
      <div class="lista-params" data-help="ind-params">${PARAMS.map(([k, n, ic]) => `<button class="btn grande-op op-desc" data-a="indParam" data-v="${k}">${icon(ic)}<span><strong>${n}</strong><small>Agora: ${NOMES[k][S.pref[k]]}</small></span></button>`).join('')}</div></div>`;
    const [k, n, , ops] = PARAMS.find(x => x[0] === p.param);
    const err = p.tentou ? valInd(p.esc) : null;
    return cab(n) + `<div class="corpo">
      ${avisoHTML(err?.texto)}
      <p class="lead">Escolha uma opção:</p>
      <div class="ind-ops laco" data-help="ind-ops">${ops.map(v => {
        const sel = p.esc[k] === v, pr = { ...p.esc, [k]: v };
        let prev = '';
        if (k === 'blocos') prev = `<div class="tema am-tema" ${temaAttr(pr, 0.55)}><div class="grade">${['telefone', 'camera', 'whatsapp', 'galeria'].slice(0, v === 'grande' ? 2 : v === 'medio' ? 3 : 4).map(id => tileMini(appById(id))).join('')}</div></div>`;
        if (k === 'contraste') prev = `<div class="tema am-tema" ${temaAttr({ ...pr, fs: 'normal' })}><p class="am-txt">Remédio da pressão às 08:00</p></div>`;
        if (k === 'fs') prev = `<div class="tema am-tema" ${temaAttr(pr)}><p class="am-txt">Remédio às 08:00</p></div>`;
        if (k === 'trava') prev = `<p class="ind-desc">${icon('cadeado')}${v ? 'Os blocos ficam fixos e não mudam de lugar.' : 'Os blocos ficam sem o selo de trava.'}</p>`;
        return `<button class="ind-op ${sel ? 'sel' : ''} ${err && sel ? 'realce' : ''}" data-a="indOpcao" data-v="${v}" aria-pressed="${sel}">
          <span class="ind-rot">${sel ? icon('check') : ''}${NOMES[k][v]}</span>${prev}</button>`;
      }).join('')}</div>
      <button class="btn pri" data-a="indConfirmar" data-help="ind-confirmar">${icon('check')}<span>Confirmar</span></button>
      <button class="btn" data-a="indOutro">${icon('lista')}<span>Escolher outro item</span></button></div>`;
  },
};
const valInd = e => e.fs === 'muito' && e.blocos === 'pequeno'
  ? { texto: 'Essa letra não cabe nos blocos pequenos. Escolha blocos maiores ou uma letra menor.', campos: [], sels: ['.ind-op.sel'] } : null;
A.indParam = v => { const p = atual().p; p.param = v; p.esc = { ...S.pref }; p.tentou = false; refresh('.laco'); };
A.indOpcao = v => { const p = atual().p; p.esc[p.param] = p.param === 'trava' ? v === 'true' : v; refresh(); };
A.indOutro = () => { const p = atual().p; p.param = null; p.tentou = false; refresh(); };
A.indConfirmar = async () => {
  const p = atual().p; p.tentou = true;
  await proc('Conferindo…', 800);
  if (valInd(p.esc)) { refresh(); pulsar(['.ind-op.sel']); return; }
  p.tentou = false;
  go('individualRev', { esc: { ...p.esc }, param: p.param });
};
T.individualRev = {
  render(p) {
    const [k, n] = PARAMS.find(x => x[0] === p.param);
    return cab('Revisar alteração') + `<div class="corpo">
      <div class="cartao"><p class="lead">Você mudou <strong>${n.toLowerCase()}</strong>:</p>
        <p class="mudanca">${NOMES[k][S.pref[k]]} ${icon('seta')} <strong>${NOMES[k][p.esc[k]]}</strong></p></div>
      <p class="lead">Veja como a tela inicial vai ficar:</p>
      ${miniInicio(p.esc)}
      <div class="acoes-fixas">
        <button class="btn pri" data-a="aplicarInd" data-help="aplicar">${icon('check')}<span>Aplicar na tela inicial</span></button>
        <button class="btn" data-a="voltar">${icon('voltar')}<span>Mudar o item</span></button></div></div>`;
  },
};
A.aplicarInd = () => aplicarVisual(atual().p.esc, false, 'individual');

/* -------------------------------------------------------------------------
 * Organizar aplicativos (triagem Sim/Não)
 * - Fila por frequência de uso; um app por vez, sem arrastar.
 * - Tela cheia → diálogo sugerindo o app menos usado para trocar.
 * - Telefone é essencial e não pode ser ocultado.
 * - Revisão final com prévia; tocar num app reabre a decisão dele.
 ------------------------------------------------------------------------- */
T.organizar = {
  render() {
    const prio = porFreq(S.prio).map(appById), outros = outrosApps();
    return cab('Organizar aplicativos') + `<div class="corpo">
      <section class="cartao" data-help="o-resumo"><h2 class="cartao-tit">Na tela principal: ${prio.length}</h2>
        <div class="mini-apps">${prio.map(a => `<span class="mini-app"><i style="--c:${a.cor}">${icon(a.ic)}</i>${a.nome}</span>`).join('')}</div>
        <h2 class="cartao-tit">Em Outros aplicativos: ${outros.length}</h2></section>
      <button class="btn pri grande-op op-desc" data-a="orgTriagem" data-help="o-triagem">${icon('tarefas')}<span><strong>Escolher de novo, um por um</strong><small>Respondo Sim ou Não para cada aplicativo</small></span></button>
      <button class="btn grande-op op-desc" data-a="orgEspecifico" data-help="o-especifico">${icon('app')}<span><strong>Mudar um aplicativo específico</strong><small>Escolha só um aplicativo para mudar de lugar</small></span></button>
    </div>`;
  },
};
const novaTriagem = onb => ({ onb, fila: [...S.apps].sort((a, b) => b.freq - a.freq).map(a => a.id), i: 0, prio: [] });
A.orgTriagem = () => go('triagem', novaTriagem(false));
A.orgEspecifico = () => go('orgLista', {});
T.orgLista = {
  render: () => cab('Qual aplicativo?') + `<div class="corpo"><p class="lead">Toque no aplicativo que você quer mudar.</p>
    <ul class="lista-apps">${[...S.apps].sort((a, b) => b.freq - a.freq).map(a => `<li><button class="linha-app" data-a="orgEscolher" data-v="${a.id}">
      <span class="la-ic" style="--c:${a.cor}">${icon(a.ic)}</span><span>${a.nome}<small>${S.prio.includes(a.id) ? 'Na tela principal' : 'Em Outros aplicativos'}</small></span>${icon('seta')}</button></li>`).join('')}</ul></div>`,
};
A.orgEscolher = v => go('triagem', { fila: [v], i: 0, prio: [...S.prio], so: true });

T.triagem = {
  render(p) {
    const a = appById(p.fila[p.i]), lim = limite();
    const tit = p.onb ? 'Agora vamos escolher seus aplicativos' : 'Organizar aplicativos';
    return cab(tit, { semVoltar: p.onb }) + `<div class="corpo">
      ${p.so ? '' : `<p class="progresso-txt">${p.i + 1} de ${p.fila.length}</p><div class="barra-prog"><i style="width:${(p.i + 1) / p.fila.length * 100}%"></i></div>`}
      <div class="aviso-slot"></div>
      <div class="tri-card laco" data-help="tri-card">
        <div class="tri-ic" style="--c:${a.cor}">${icon(a.ic)}</div>
        <h2 class="tri-nome">${a.nome}</h2>
        <p class="tri-freq">Você usa cerca de <strong>${a.freq} vezes por semana</strong></p>
        <p class="pergunta">Deseja manter este aplicativo na tela principal?</p>
        <p class="dica-peq">Nenhum aplicativo será apagado. Os que você não mantiver ficam em “Outros aplicativos”.</p></div>
      <div class="acoes-fixas">
        <div class="tri-bts" data-help="tri-sim-nao">
          <button class="btn ok tri-bt" data-a="triSim">${icon('check')}<span>Sim<small>Manter</small></span></button>
          <button class="btn tri-bt" data-a="triNao">${icon('x')}<span>Não<small>Guardar em Outros</small></span></button></div>
        <p class="dica-peq centro">Na tela principal: ${p.prio.length} de ${lim}</p></div>
    </div>`;
  },
  fora(ev) { if (ev.target.closest('.tri-card')) return; avisoTemp('Toque em Sim ou em Não.', ['.tri-bt']); },
};
async function triAnim(dir) {
  const c = $('.tri-card', telaAtual());
  if (c && !RM.matches) { c.classList.add(dir === 'cima' ? 'voa-cima' : 'voa-baixo'); await espera(330); }
}
async function triProx(p) {
  p.i++;
  if (p.i >= p.fila.length) {
    await proc('Montando sua tela inicial…', 900);
    go('triagemRev', { onb: p.onb, prio: [...p.prio] }, 'continuum', { substituirDesde: p.deRev ? 'triagemRev' : 'triagem' });
    return;
  }
  refresh('.laco');
}
A.triSim = async () => {
  const p = atual().p, id = p.fila[p.i], a = appById(id);
  if (!p.prio.includes(id)) {
    const lim = limite();
    if (p.prio.length >= lim) {
      const cands = p.prio.map(appById).filter(x => !x.essencial).sort((x, y) => x.freq - y.freq);
      const r = await dialogo({
        titulo: `A tela principal está cheia (${p.prio.length} de ${lim})`,
        texto: `Para manter ${a.nome}, escolha um app para mover para Outros:`,
        botoes: [...cands.map((c, i) => ({ html: `${icon(c.ic)}<span>Mover ${c.nome}${i === 0 ? ' <span class="selo selo-ok">Sugestão</span>' : ''}<small>usa ${c.freq} vezes por semana</small></span>`, valor: c.id, cls: 'dlg-op' })),
          { rotulo: `Deixar ${a.nome} em Outros`, valor: null, cls: 'pri' }],
      });
      if (r == null) { await triAnim('baixo'); return triProx(p); }
      p.prio = p.prio.filter(x => x !== r);
    }
    p.prio.push(id);
  }
  await triAnim('cima'); triProx(p);
};
A.triNao = async () => {
  const p = atual().p, a = appById(p.fila[p.i]);
  if (a.essencial) {
    await dialogo({ titulo: `${a.nome} é essencial`, texto: `O ${a.nome} é essencial e precisa ficar na tela principal.`, botoes: [{ rotulo: 'Entendi', cls: 'pri' }] });
    return;
  }
  p.prio = p.prio.filter(x => x !== a.id);
  await triAnim('baixo'); triProx(p);
};
T.triagemRev = {
  render(p) {
    const prio = porFreq(p.prio).map(appById), outros = S.apps.filter(a => !p.prio.includes(a.id));
    return cab('Revisar e confirmar', { semVoltar: p.onb }) + `<div class="corpo">
      <p class="lead">Assim vai ficar sua tela inicial. Toque em um aplicativo se quiser mudar a escolha.</p>
      <div class="previa-org" data-help="rev-previa"><div class="grade">${prio.map(a => `<button class="tile" style="--c:${a.cor}" data-a="revAlterar" data-v="${a.id}">${icon(a.ic, 'tile-ic')}<span class="tile-lbl">${a.nome}</span></button>`).join('')}</div></div>
      <section class="cartao" data-help="rev-outros"><h2 class="cartao-tit">${icon('grade')} Outros aplicativos (${outros.length})</h2>
        <div class="chips">${outros.map(a => `<button class="chip chip-ic" data-a="revAlterar" data-v="${a.id}">${icon(a.ic)}<span>${a.nome}</span></button>`).join('')}</div></section>
      <div class="acoes-fixas"><button class="btn pri" data-a="orgConfirmar" data-help="o-confirmar">${icon('check')}<span>Confirmar organização</span></button></div></div>`;
  },
};
A.revAlterar = v => { const p = atual().p; go('triagem', { fila: [v], i: 0, prio: [...p.prio], so: true, deRev: true, onb: p.onb }); };
A.orgConfirmar = async () => {
  const p = atual().p;
  await proc('Fixando seus blocos…', 1000);
  S.prio = porFreq(p.prio);
  if (p.onb) S.config = true;
  go('inicio', { toast: 'Pronto! Sua tela inicial está organizada.' }, 'turnstile', { raiz: true });
};

/* -------------------------------------------------------------------------
 * Busca ("Pergunte ou procure algo")
 * Voz simulada ou texto. Primeiro procura entre os aplicativos instalados
 * (cenário 4: "não há nenhum aplicativo com o nome TSMC"); se achar, mostra
 * o app para abrir. Senão, procura em sequência: Contatos → Google → YouTube.
 * A pergunta sobre TSMC tem resposta pronta; outros termos mostram só o
 * cabeçalho de resultados do Google.
 ------------------------------------------------------------------------- */
const FONTES = ['Aplicativos', 'Contatos', 'Google', 'YouTube'];
const ehTsmc = q => { const n = norm(q); return n.includes('tsmc') || n.includes('teesseemece') || n.includes('teessemece'); };
// app cujo nome está na busca ("whats", "abrir a câmera", "galeria"...)
function appsDaBusca(q) {
  const n = norm(q); if (n.length < 3) return [];
  return S.apps.filter(a => { const k = norm(a.nome); return k.includes(n) || n.includes(k); });
}
T.busca = {
  render(p) {
    let res = '';
    const fontes = p.apps?.length ? FONTES.slice(0, 1) : FONTES;
    if (p.fase === 'buscando' || p.fase === 'res') {
      res = `<div class="fontes" data-help="b-fontes" aria-live="polite">Procurando em: ${fontes.map((f, i) => {
        const st = p.fase === 'res' || i < p.passo ? 'feito' : i === p.passo ? 'agora' : '';
        return `<span class="fonte ${st}">${st === 'feito' ? icon('check') : ''}${f}</span>`;
      }).join('<span class="seta-f">→</span>')}</div>`;
    }
    if (p.fase === 'res' && p.apps?.length) {
      res += `<section class="res cartao destaque"><h2 class="res-tit">${icon('app')} Aplicativos no seu celular</h2>
        <ul class="lista-apps">${p.apps.map(a => `<li><button class="linha-app" data-a="abrirApp" data-v="${a.id}"><span class="la-ic" style="--c:${a.cor}">${icon(a.ic)}</span><span>${a.nome}<small>Toque para abrir</small></span>${icon('seta')}</button></li>`).join('')}</ul></section>`;
    } else if (p.fase === 'res') {
      res += p.tsmc ? `
        <section class="res cartao"><h2 class="res-tit">${icon('contatos')} Contatos</h2><p>Nenhum contato com esse nome.</p></section>
        <section class="res cartao destaque"><h2 class="res-tit">${icon('globo')} Google</h2>
          <p class="res-g">TSMC (pronuncia-se tê-esse-eme-cê) é uma empresa de Taiwan que fabrica chips (semicondutores) com máquinas de altíssima precisão.</p></section>
        <section class="res cartao"><h2 class="res-tit">${icon('video')} YouTube</h2><ul class="lista-info">
          ${['Como a TSMC fabrica chips', 'TSMC: a fábrica de chips de Taiwan', 'O que são semicondutores?'].map(t => `<li class="linha-info">${icon('video')}<span class="li-txt"><strong>${t}</strong><small>vídeo</small></span></li>`).join('')}</ul></section>`
        : `<section class="res cartao"><h2 class="res-tit">${icon('globo')} Resultados do Google para “${esc(p.q)}”</h2><p class="dica-peq">Resultados simulados no protótipo.</p></section>`;
    }
    // A pergunta reconhecida (voz ou texto) aparece inteira, e não só cortada dentro do campo.
    const perg = p.fase ? `<div class="b-pergunta" id="b-pergunta" data-help="b-pergunta"><small>Você perguntou:</small><strong>“${esc(p.q)}”</strong></div>` : '';
    res = perg + res;
    return cab('Informações') + `<div class="corpo">
      <p class="lead">Pergunte ou procure qualquer coisa. Eu procuro no celular e na internet.</p>
      <div class="busca-linha"><input class="entrada" id="b-campo" data-help="b-campo" data-in="buscaQ" data-enter="buscar" value="${esc(p.q || '')}" placeholder="Escreva aqui" aria-label="O que você quer procurar" autocomplete="off">
        <button class="btn pri bt-procurar" data-a="buscar">${icon('lupa')}<span>Procurar</span></button></div>
      <button class="mic-grande" id="b-voz" data-a="buscaVoz" data-help="b-voz">${icon('mic')}<span>Toque e fale</span></button>
      ${res}</div>`;
  },
};
INP.buscaQ = v => { atual().p.q = v; };
async function executarBusca(p) {
  p.fase = 'buscando'; p.passo = 0; p.tsmc = ehTsmc(p.q); p.apps = [];
  for (let i = 0; i < FONTES.length; i++) {
    p.passo = i; if (!ativa(p)) return; refresh();
    if (i === 0) rolarPergunta(); // mostra o "Procurando em:" acontecendo
    await espera(750);
    if (i === 0) { p.apps = appsDaBusca(p.q); if (p.apps.length) break; } // achou app: não vai à internet
  }
  p.fase = 'res';
  if (ativa(p)) { refresh('.res'); rolarPergunta(); }
}
// Leva a pergunta para o topo, para os resultados não ficarem abaixo da tela.
function rolarPergunta() {
  $('#b-pergunta', telaAtual())?.scrollIntoView({ block: 'start', behavior: RM.matches ? 'auto' : 'smooth' });
}
A.buscar = () => { const p = atual().p; p.q = ($('#b-campo')?.value || '').trim(); if (!p.q) { $('#b-campo')?.focus(); return; } executarBusca(p); };
A.buscaVoz = async () => { const p = atual().p; await ouvir('O que é tê esse eme cê?'); p.q = 'O que é tê esse eme cê?'; if (ativa(p)) executarBusca(p); };

/* -------------------------------------------------------------------------
 * Apps de terceiros simulados (WhatsApp, Câmera, Telefone e genéricos)
 * Existem para dar alvos aos guias de ajuda. Ícones genéricos, sem logotipos.
 * Nessas telas o botão de ajuda só aparece após inatividade.
 ------------------------------------------------------------------------- */
T.app = {
  app: true,
  render(p) {
    const a = appById(p.id);
    const head = (extra = '') => `<header class="app-cab" style="--c:${a.cor}">${icon(a.ic)}<h1>${a.nome}</h1>${extra}</header>`;
    if (p.id === 'whatsapp') {
      if (p.conv != null) {
        const c = S.wa[p.conv];
        return `<header class="app-cab" style="--c:${a.cor}">${icon('contatos')}<h1>${esc(c.nome)}</h1></header><div class="corpo wa-chat">
          <div class="wa-msgs" data-help="wa-msg">${c.msgs.map(([q, t]) => `<p class="wa-bolha ${q}">${esc(t)}</p>`).join('')}</div>
          <div class="wa-escrever"><input class="entrada" data-in="waTexto" data-enter="waEnviar" placeholder="Escreva sua mensagem" aria-label="Mensagem" autocomplete="off" value="${esc(p.txt || '')}">
          <button class="btn ok wa-enviar" data-a="waEnviar">${icon('enviar')}<span>Enviar</span></button></div></div>`;
      }
      if (p.novo) return head() + `<div class="corpo"><h2 class="cartao-tit">Escolha o contato</h2><ul class="lista-apps">${S.contatosWa.map((n, i) => `<li><button class="linha-app" data-a="waContato" data-v="${i}"><span class="la-ic" style="--c:#008A00">${icon('contatos')}</span><span>${esc(n)}</span>${icon('seta')}</button></li>`).join('')}</ul></div>`;
      const q = norm(p.q || ''), lista = S.wa.map((c, i) => [c, i]).filter(([c]) => !q || norm(c.nome).includes(q));
      return head(`<button class="app-bt" id="wa-busca" data-a="waBusca" data-help="wa-busca">${icon('lupa')}<span>Procurar</span></button>`) + `<div class="corpo">
        ${p.busca ? `<input class="entrada" id="wa-q" data-in="waQ" placeholder="Nome da pessoa" aria-label="Procurar conversa" value="${esc(p.q || '')}" autocomplete="off">` : ''}
        <button class="btn ok" id="wa-novo" data-a="waNovo" data-help="wa-novo">${icon('mais')}<span>Nova conversa</span></button>
        <ul class="wa-lista" id="wa-lista">${lista.map(([c, i]) => `<li><button class="wa-conv" id="wa-c${i}" data-a="waAbrir" data-v="${i}" ${i === 0 ? 'data-help="wa-conversa"' : ''}>
          <span class="la-ic" style="--c:#5A6A7A">${icon('contatos')}</span><span class="wa-txt"><strong>${esc(c.nome)}</strong><small>${esc(c.msgs[c.msgs.length - 1][1])}</small></span><span class="wa-hora">${c.hora}</span></button></li>`).join('') || '<li class="vazio-txt">Nenhuma conversa com esse nome.</li>'}</ul></div>`;
    }
    if (p.id === 'camera') {
      return head() + `<div class="corpo cam">
        <div class="cam-visor ${p.flash ? 'flash' : ''}" id="cam-visor" data-help="cam-visor"><span>${p.frente ? 'Câmera da frente' : 'Câmera de trás'}</span></div>
        <div class="cam-ctrl">
          <button class="cam-mini" id="cam-miniatura" data-a="camMini" data-help="cam-miniatura">${icon('galeria')}<span>${p.fotos ? p.fotos + (p.fotos > 1 ? ' fotos' : ' foto') : 'Fotos'}</span></button>
          <button class="cam-disparo" id="cam-disparo" data-a="camDisparo" data-help="cam-disparo"><i>${icon('camera')}</i><span>Tirar foto</span></button>
          <button class="cam-mini" id="cam-virar" data-a="camVirar" data-help="cam-virar">${icon('virar')}<span>Virar</span></button></div>
        ${p.msg ? `<p class="dica-peq centro" role="status">${p.msg}</p>` : ''}</div>`;
    }
    if (p.id === 'telefone') {
      const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
      if (p.ligando) return head() + `<div class="corpo centro-topo"><div class="tut-ic">${icon('telefone')}</div><p class="lead">Ligando para</p><p class="resultado-g">${esc(p.num)}</p>
        <button class="btn perigo" data-a="telDesligar">${icon('x')}<span>Desligar</span></button></div>`;
      return head() + `<div class="corpo">
        <output class="tel-num ${p.num ? '' : 'vazio'}" id="tel-num" data-help="tel-num">${esc(p.num || 'Digite o número')}</output>
        <div class="tel-teclado" id="tel-teclado" data-help="tel-teclado">${teclas.map(t => `<button class="tecla" data-a="telTecla" data-v="${t}">${t}</button>`).join('')}</div>
        <div class="tel-acoes"><button class="btn" data-a="telApagar" ${p.num ? '' : 'disabled'}>${icon('apagar')}<span>Apagar</span></button>
        <button class="btn ok" id="tel-ligar" data-a="telLigar" data-help="tel-ligar" ${p.num ? '' : 'disabled'}>${icon('telefone')}<span>Ligar</span></button></div></div>`;
    }
    return head() + `<div class="corpo centro-topo" data-help="app-simulado"><div class="tut-ic" style="color:${a.cor}">${icon(a.ic)}</div>
      <p class="lead centro">Aplicativo simulado no protótipo.</p></div>`;
  },
};
const pApp = () => atual().p;
A.waBusca = () => { const p = pApp(); p.busca = !p.busca; if (!p.busca) p.q = ''; refresh(); if (p.busca) $('#wa-q')?.focus(); };
INP.waQ = v => { const p = pApp(); p.q = v; const el = telaAtual(); const pos = $('#wa-q', el).selectionStart; refresh(); const i = $('#wa-q', telaAtual()); i.focus(); i.setSelectionRange(pos, pos); };
A.waAbrir = v => go('app', { id: 'whatsapp', conv: +v });
A.waNovo = () => go('app', { id: 'whatsapp', novo: true });
A.waContato = v => {
  const nome = S.contatosWa[+v];
  let i = S.wa.findIndex(c => c.nome === nome);
  if (i < 0) { S.wa.push({ nome, hora: 'Agora', msgs: [] }); i = S.wa.length - 1; }
  go('app', { id: 'whatsapp', conv: i }, 'continuum', { substituir: true });
};
INP.waTexto = v => { pApp().txt = v; };
A.waEnviar = () => {
  const p = pApp(), t = (p.txt || '').trim(); if (!t) return;
  S.wa[p.conv].msgs.push(['eu', t]); S.wa[p.conv].hora = 'Agora'; p.txt = '';
  refresh(); const m = $('.wa-msgs', telaAtual()); m?.lastElementChild?.scrollIntoView({ block: 'nearest' });
};
A.camDisparo = async () => { const p = pApp(); p.fotos = (p.fotos || 0) + 1; p.flash = true; p.msg = 'Foto guardada na Galeria.'; refresh(); await anim(250); p.flash = false; if (ativa(p)) refresh(); };
A.camVirar = () => { const p = pApp(); p.frente = !p.frente; p.msg = ''; refresh(); };
A.camMini = () => { const p = pApp(); p.msg = p.fotos ? 'Suas fotos ficam guardadas na Galeria.' : 'Você ainda não tirou fotos agora.'; refresh(); };
A.telTecla = v => { const p = pApp(); if ((p.num || '').length < 15) p.num = (p.num || '') + v; refresh(); };
A.telApagar = () => { const p = pApp(); p.num = (p.num || '').slice(0, -1); refresh(); };
A.telLigar = () => { const p = pApp(); if (p.num) { p.ligando = true; refresh(); } };
A.telDesligar = () => { const p = pApp(); p.ligando = false; refresh(); };

/* -------------------------------------------------------------------------
 * Ajuda contextual
 * - Overlay: máscara SVG com recortes sobre cada [data-help] visível.
 * - Tocar num elemento → explicação (O que é / Como funciona / O que significa).
 * - Tocar num app (ou escolher na lista) → guias daquele app.
 * - Funções do celular → guia passo a passo com holofote e progresso.
 * - Voltar da barra de navegação fecha a ajuda.
 ------------------------------------------------------------------------- */
const EXPL = {
  ajuda: ['Botão de ajuda', 'É o botão "? Ajuda" que fica no canto de baixo da tela.', 'Toque nele quando ficar em dúvida. A tela escurece e mostra o que pode ser explicado. Se você ficar parado um tempo, ele pisca para lembrar que está ali.', 'Você nunca está sozinho: dá para pedir explicação de qualquer coisa, a qualquer hora, sem estragar nada.'],
  perm: ['Permissões', 'É a lista do que eu preciso poder fazer no seu celular.', 'Tocando em "Aceitar e continuar" você deixa eu organizar a tela, o relógio, a agenda e a memória.', 'Sem essas permissões eu não consigo ajudar. Nada é apagado sem você confirmar antes.'],
  aceitar: ['Aceitar e continuar', 'É o botão que dá as permissões e começa a configuração.', 'Toque nele uma vez. Depois vem um pequeno passeio e os ajustes.', 'Quer dizer que você concorda em deixar eu organizar o celular para você.'],
  info: ['Barra de Informações', 'É o lugar para perguntar ou procurar qualquer coisa.', 'Toque nela e escreva, ou toque no microfone e fale. Eu procuro nos seus contatos, no Google e no YouTube.', 'Você não precisa saber qual aplicativo abrir: é só perguntar aqui.'],
  'faixa-mem': ['Aviso de memória', 'É um aviso de que a memória do celular está quase cheia.', 'Toque no aviso para ver o que está ocupando espaço e liberar memória em poucos toques.', 'Com a memória cheia, o celular fica lento e não deixa baixar aplicativos nem tirar fotos.'],
  'faixa-ag': ['Próximo compromisso', 'Mostra o próximo remédio, exame ou consulta da sua agenda.', 'Toque no aviso para abrir a agenda.', 'É um lembrete para você não esquecer o que vem a seguir.'],
  tarefas: ['Tarefas fáceis', 'É o bloco que junta relógio, agenda, memória e ajustes num só lugar.', 'Toque nele para ver todas as coisas que o celular pode fazer por você, com explicação.', 'São as tarefas do dia a dia, feitas de um jeito simples.'],
  outros: ['Outros aplicativos', 'É a gaveta onde ficam os aplicativos que você usa pouco.', 'Toque para ver a lista completa. Eles continuam no celular, só não ocupam a tela principal.', 'A tela principal fica limpa, só com o que você mais usa.'],
  'outros-lista': ['Lista de outros aplicativos', 'São os aplicativos guardados fora da tela principal.', 'Toque em um deles para abrir.', 'Nada foi apagado: eles só estão guardados aqui.'],
  trava: ['Blocos travados', 'É o selo que mostra que os blocos estão presos no lugar.', 'Com a trava ligada, os blocos não mudam de lugar e não dá para arrastar sem querer.', 'Sua tela fica sempre igual: você sempre acha tudo no mesmo lugar.'],
  'menu-relogio': ['Relógio', 'Junta alarme, timer e cronômetro.', 'Toque para criar um alarme, contar um tempo (por exemplo, do bolo no forno) ou marcar quanto tempo algo demora.', 'É o relógio do celular, explicado em palavras simples.'],
  'menu-agenda': ['Agenda', 'É onde você marca remédios, exames e consultas.', 'Toque para ver os compromissos de hoje e adicionar novos.', 'O celular avisa você na hora certa, para não esquecer.'],
  'menu-memoria': ['Memória', 'Mostra quanto espaço sobra no celular.', 'Toque para ver o que ocupa espaço e apagar o que não precisa.', 'Liberar memória deixa o celular mais rápido.'],
  'menu-visual': ['Ajustar a tela', 'Muda o tamanho dos blocos, as cores e o tamanho da letra.', 'Toque e compare as opções lado a lado. Você escolhe a que enxerga melhor.', 'A tela se adapta a você, e não o contrário.'],
  'menu-organizar': ['Organizar aplicativos', 'Escolhe quais aplicativos ficam na tela principal.', 'Eu mostro um aplicativo de cada vez e você responde Sim ou Não.', 'Só o que você usa de verdade fica à vista.'],
  'rel-alarmes': ['Seus alarmes', 'É a lista dos alarmes que já existem.', 'Cada linha mostra o nome, os dias e o horário em que o alarme toca.', 'Esses alarmes já estão ligados e vão tocar.'],
  'rel-criar': ['Criar alarme', 'Cria um alarme novo.', 'Você escolhe para que é, o horário e os dias.', 'O celular vai tocar um som na hora marcada.'],
  'rel-timer': ['Timer (contagem regressiva)', 'Conta um tempo para trás até chegar a zero.', 'Você escolhe quanto tempo quer (por exemplo, 30 minutos) e toca em Iniciar.', 'Quando o tempo acabar, o celular avisa com um som.'],
  'rel-crono': ['Cronômetro', 'Marca quanto tempo alguma coisa demora.', 'Toque em Iniciar, depois em Pausar quando terminar.', 'Serve, por exemplo, para medir uma caminhada.'],
  'a-voz': ['Falar o alarme', 'Cria o alarme pela sua voz.', 'Toque e fale, por exemplo: "Tomar remédio às oito da manhã, todos os dias". Eu preencho tudo.', 'Você não precisa escrever nada.'],
  'a-nome': ['Nome do alarme', 'Diz para que é o alarme.', 'Toque em uma das opções prontas ou escreva um nome.', 'Quando o alarme tocar, esse nome aparece na tela.'],
  'a-hora': ['Horário', 'É a hora em que o alarme vai tocar.', 'Use − e + de Hora para mudar a hora, e − e + de Minutos para mudar os minutos.', 'Não tem roleta nem nada para arrastar: só tocar.'],
  'a-dias': ['Dias', 'Os dias da semana em que o alarme toca.', 'Toque nos dias que quiser, ou em "Todos os dias".', 'Os dias marcados ficam coloridos.'],
  'a-salvar': ['Salvar alarme', 'Guarda o alarme.', 'Toque depois de escolher o horário. Eu confiro se está tudo certo.', 'Depois de salvo, o alarme passa a valer.'],
  'al-card': ['Alarme criado', 'Mostra o alarme que você acabou de criar.', 'Confira o horário, o nome e os dias.', 'Se algo estiver errado, toque em Editar alarme.'],
  'al-editar': ['Editar alarme', 'Volta para mudar o alarme.', 'Toque e altere o que quiser.', 'Você pode corrigir quando quiser.'],
  'tm-tempo': ['Tempo do timer', 'É quanto tempo o timer vai contar.', 'Use − e + para escolher horas e minutos.', 'O timer conta para trás até chegar a zero.'],
  'tm-iniciar': ['Iniciar', 'Começa a contagem.', 'Fica apagado enquanto o tempo for zero.', 'Depois de iniciar, você pode sair da tela que o timer continua.'],
  'tm-anel': ['Timer em andamento', 'Mostra quanto tempo falta.', 'O círculo vai diminuindo até acabar.', 'Quando chegar a zero, o celular toca um som.'],
  'cr-visor': ['Tempo marcado', 'Mostra minutos, segundos e décimos.', 'O número corre enquanto o cronômetro está ligado.', 'É o tempo que passou desde que você tocou em Iniciar.'],
  'cr-botoes': ['Iniciar, pausar e zerar', 'Controlam o cronômetro.', 'Iniciar começa, Pausar para, Zerar volta ao zero.', 'Zerar só funciona com o cronômetro parado.'],
  'cr-resultado': ['Ver resultado', 'Mostra o tempo final marcado.', 'Fica disponível quando o cronômetro está pausado.', 'É o resultado da sua medição.'],
  'ag-hoje': ['Hoje', 'Mostra os remédios e compromissos de hoje.', 'Os que já passaram têm um ✓.', 'Assim você sabe o que já foi e o que ainda falta hoje.'],
  'ag-add': ['Adicionar remédio, exame ou consulta', 'Marca um compromisso novo.', 'Primeiro você escolhe o que é, depois o nome, o dia e a hora. Pode também falar.', 'Nada é salvo antes de você conferir.'],
  'ag-ver': ['Ver agenda completa', 'Mostra todos os seus compromissos.', 'Eu busco na sua Google Agenda. Precisa de internet.', 'Inclui os remédios de todos os dias e os exames e consultas marcados.'],
  'ag-todos-dias': ['Todos os dias', 'São os remédios que se repetem diariamente.', 'Cada linha mostra o remédio e o horário.', 'O celular avisa todo dia nesse horário.'],
  'ag-lista': ['Compromissos marcados', 'Exames, consultas e outros compromissos, por data.', 'O mais próximo aparece primeiro. O que você acabou de criar tem o selo "Novo".', 'Você será avisado na véspera.'],
  'f-voz': ['Falar o compromisso', 'Marca o compromisso pela sua voz.', 'Toque e fale, por exemplo: "Exame de sangue na quinta às sete e meia". Eu preencho e mostro para você conferir.', 'Você não precisa escrever nada.'],
  'f-tipo': ['O que marcar', 'Diz se é remédio, exame, consulta ou outra coisa.', 'Toque em uma das opções.', 'Assim eu sei quando avisar: remédio na hora, exame e consulta na véspera.'],
  'f-nome': ['Nome', 'É o que você vai marcar: qual consulta, qual exame ou qual remédio.', 'Toque numa das sugestões ou escreva no espaço branco, por exemplo "Cardiologista" ou "Exame de sangue".', 'Esse nome aparece na sua agenda e no aviso.'],
  'f-data': ['Dia', 'O dia do compromisso.', 'Toque em Hoje ou Amanhã, ou use as setas para passar os dias.', 'O dia escolhido aparece escrito por extenso.'],
  'f-hora': ['Horário', 'A hora do compromisso.', 'O número da esquerda é a hora e muda com os botões de Hora. O da direita são os minutos e muda com os botões de Minutos.', 'Começa em 08:00 no primeiro toque.'],
  'f-rec': ['Repete?', 'Diz se o compromisso acontece mais de uma vez.', 'Para exame, deixe "Não repete". Para remédio diário, escolha "Todo dia".', 'Se repetir, o aviso também se repete.'],
  'f-revisar': ['Revisar', 'Mostra tudo o que você preencheu, para conferir.', 'Toque depois de preencher. Se faltar algo, eu mostro o quê.', 'Nada é salvo antes de você confirmar.'],
  'ev-resumo': ['Resumo do compromisso', 'É o que você preencheu, em letra grande.', 'Confira cada linha com calma.', 'Se estiver certo, toque em Confirmar.'],
  'ev-confirmar': ['Confirmar', 'Salva o compromisso na sua agenda.', 'Toque uma vez e espere a confirmação.', 'Depois disso eu aviso você na hora certa.'],
  'ev-corrigir': ['Corrigir alguma coisa', 'Volta para o formulário, com tudo preenchido.', 'Mude só o que estiver errado.', 'Nada é perdido.'],
  'ev-ok-ver': ['Ver agenda completa', 'Abre a lista de todos os compromissos.', 'O que você acabou de criar aparece destacado.', 'Serve para conferir que ficou salvo.'],
  'm-barra': ['Barra da memória', 'Mostra quanto da memória já está ocupado.', 'Quanto mais cheia a barra, menos espaço sobra. Vermelho quer dizer quase cheia.', 'Os números dizem quanto está usado e quanto ainda está livre.'],
  'm-rapida': ['Limpeza rápida', 'Apaga arquivos temporários.', 'Eu procuro arquivos que os aplicativos guardam e não fazem falta, e marco para você.', 'É o jeito mais rápido e seguro de liberar espaço.'],
  'm-categoria': ['Limpeza por categoria', 'Mostra suas fotos, vídeos, cópias repetidas e aplicativos.', 'Você vê o tamanho de cada um e escolhe Manter ou Excluir. Eu já deixo sugestões marcadas.', 'Serve para liberar bastante espaço de uma vez.'],
  'rap-lista': ['Arquivos temporários', 'São arquivos que os aplicativos guardam por um tempo.', 'Os marcados com ✓ serão apagados. Toque para marcar ou desmarcar.', 'Apagar esses arquivos não apaga suas fotos nem conversas.'],
  'rap-confirmar': ['Confirmar', 'Leva os itens marcados para a lixeira temporária.', 'Ainda não apaga nada: você confere antes.', 'O número mostra quantos itens e quanto espaço.'],
  lixeira: ['Lixeira temporária', 'É um lugar onde os itens esperam antes de serem apagados de vez.', 'Confira a lista. Se mudar de ideia, toque em Mudar itens.', 'Nada é apagado sem você confirmar.'],
  'lix-excluir': ['Excluir itens', 'Apaga de vez os itens da lixeira.', 'Toque só quando tiver certeza.', 'Depois disso o espaço fica livre.'],
  'lix-editar': ['Mudar itens', 'Volta para a lista para mudar o que vai ser apagado.', 'Os itens saem da lixeira e você pode escolher de novo.', 'Nada é perdido.'],
  'cat-filtros': ['Mostrar', 'Filtra a lista por tipo.', 'Toque em Fotos, Vídeos, Duplicados ou Aplicativos. "Todos" mostra tudo.', 'Duplicados são cópias repetidas do mesmo arquivo.'],
  'cat-ordem': ['Ordenar', 'Muda a ordem da lista.', '"Maiores primeiro" mostra o que ocupa mais espaço. "Usados há mais tempo" mostra o que você não abre faz tempo.', 'Ajuda a achar o que vale a pena apagar.'],
  'cat-item': ['Manter ou Excluir', 'Cada item tem dois botões: Manter (verde) e Excluir (vermelho).', 'Toque em um deles. Os itens que eu sugiro apagar já vêm em Excluir.', 'Só os itens em Excluir vão para a lixeira.'],
  'cat-confirmar': ['Confirmar', 'Leva os itens em Excluir para a lixeira temporária.', 'Mostra quantos itens e quanto espaço vai liberar.', 'Você ainda confere antes de apagar de vez.'],
  'res-resumo': ['Ver resumo da memória', 'Volta para o resumo, com os números atualizados.', 'Eu analiso a memória de novo.', 'Assim você vê quanto espaço tem agora.'],
  'v-atual': ['Como está agora', 'Mostra os ajustes da tela que estão valendo.', 'São quatro itens: blocos, cores, letra e trava.', 'Você pode mudar qualquer um deles.'],
  'v-guiado': ['Ajuste guiado', 'Mostra duas opções lado a lado para você comparar.', 'Toque na que você enxerga melhor. São três comparações.', 'No fim, você vê como vai ficar antes de aplicar.'],
  'v-individual': ['Mudar um item específico', 'Muda só um ajuste, sem refazer tudo.', 'Escolha o item e depois a opção.', 'Só fica disponível depois do ajuste guiado.'],
  amostra: ['Amostras', 'São duas opções de como a tela pode ficar.', 'Toque dentro da que for mais confortável para você.', 'A escolhida fica marcada com ✓.'],
  'guiado-confirmar': ['Confirmar opções', 'Termina as comparações.', 'Depois eu mostro a tela inicial com suas escolhas.', 'Você ainda pode mudar antes de aplicar.'],
  'prev-teste': ['Teste de toque', 'Serve para você experimentar os blocos.', 'Toque em um bloco da amostra e veja se eu reconheço.', 'Se for fácil acertar, as escolhas estão boas.'],
  aplicar: ['Aplicar na tela inicial', 'Passa a usar o visual escolhido.', 'Toque uma vez e espere.', 'Todas as telas passam a seguir esse visual.'],
  'ind-params': ['Itens', 'São os ajustes que você pode mudar um por um.', 'Toque no item que quer mudar.', 'Embaixo do nome aparece como está agora.'],
  'ind-ops': ['Opções', 'São as escolhas para esse item.', 'Toque na opção e depois em Confirmar.', 'A amostra mostra como fica.'],
  'ind-confirmar': ['Confirmar', 'Confere se a opção combina com o resto.', 'Se não couber, eu aviso e explico.', 'Depois você revisa antes de aplicar.'],
  'o-resumo': ['Resumo', 'Mostra quantos aplicativos estão na tela principal e quantos estão guardados.', 'Os da tela principal aparecem com o nome.', 'Os outros ficam em "Outros aplicativos".'],
  'o-triagem': ['Escolher de novo', 'Passa por todos os aplicativos, um de cada vez.', 'Para cada um, responda Sim (manter) ou Não (guardar).', 'Os mais usados aparecem primeiro.'],
  'o-especifico': ['Mudar um aplicativo', 'Muda o lugar de um aplicativo só.', 'Escolha o aplicativo e responda Sim ou Não.', 'O resto continua como está.'],
  'tri-card': ['Aplicativo da vez', 'Mostra um aplicativo e quantas vezes você usa por semana.', 'Leia e responda embaixo.', 'Os que você mais usa vêm primeiro.'],
  'tri-sim-nao': ['Sim ou Não', 'Sim mantém o aplicativo na tela principal. Não guarda em "Outros aplicativos".', 'Toque em Sim (Manter) ou em Não (Guardar em Outros).', 'Nenhum aplicativo é apagado: os guardados continuam abrindo pela gaveta "Outros aplicativos".'],
  'rev-previa': ['Prévia', 'É como vai ficar a sua tela inicial.', 'Toque em um aplicativo para mudar a escolha dele.', 'Nada muda antes de você confirmar.'],
  'rev-outros': ['Outros aplicativos', 'São os que vão ficar guardados.', 'Toque em um para trazer para a tela principal.', 'Eles continuam no celular.'],
  'o-confirmar': ['Confirmar organização', 'Fixa os blocos na tela inicial.', 'Toque uma vez.', 'Os blocos ficam presos no lugar.'],
  'b-campo': ['Campo de busca', 'É onde você escreve o que quer procurar.', 'Toque, escreva e depois toque em Procurar.', 'Pode ser o nome de um aplicativo, de uma pessoa ou uma pergunta.'],
  'b-voz': ['Microfone', 'Serve para perguntar falando.', 'Toque e fale normalmente. Eu escrevo o que você disse e procuro.', 'Não precisa digitar nada.'],
  'b-pergunta': ['Sua pergunta', 'É o que eu entendi da sua fala ou do que você escreveu.', 'Confira se está certo. Se não estiver, toque em "Toque e fale" de novo ou escreva no espaço branco.', 'Os resultados abaixo são para esta pergunta.'],
  'b-fontes': ['Onde eu procuro', 'Mostra onde estou procurando.', 'Primeiro nos aplicativos do celular. Se nenhum tiver esse nome, procuro nos seus contatos, depois no Google e por último no YouTube.', 'Assim você recebe respostas de dentro e de fora do celular.'],
  'wa-busca': ['Lupa', 'Serve para procurar uma conversa.', 'Toque na lupa e escreva o nome da pessoa.', 'A lista mostra só as conversas com esse nome.'],
  'wa-conversa': ['Conversa', 'Cada linha é uma conversa com uma pessoa ou grupo.', 'Toque no nome para abrir e ler as mensagens.', 'A última mensagem aparece embaixo do nome.'],
  'wa-novo': ['Nova conversa', 'É o botão verde para falar com alguém que não está na lista.', 'Toque e escolha o contato.', 'Abre uma conversa nova com essa pessoa.'],
  'wa-msg': ['Mensagens', 'São as mensagens da conversa.', 'As suas ficam à direita; as da outra pessoa, à esquerda.', 'Para responder, escreva embaixo e toque em Enviar.'],
  'cam-visor': ['Visor', 'Mostra o que a câmera está vendo.', 'Aponte o celular para o que quer fotografar.', 'A foto sai igual ao que aparece aqui.'],
  'cam-disparo': ['Botão de tirar foto', 'É o botão redondo grande.', 'Toque uma vez, segurando o celular firme.', 'A foto é guardada na Galeria.'],
  'cam-miniatura': ['Última foto', 'Mostra quantas fotos você tirou agora.', 'As fotos ficam guardadas na Galeria.', 'Você pode ver todas abrindo a Galeria.'],
  'cam-virar': ['Virar a câmera', 'Troca entre a câmera de trás e a da frente.', 'Toque uma vez para usar a da frente (para se fotografar).', 'Toque de novo para voltar.'],
  'tel-num': ['Número', 'Mostra o número que você digitou.', 'Confira antes de ligar.', 'Se errar, toque em Apagar.'],
  'tel-teclado': ['Teclado', 'São os números para discar.', 'Toque nos números um por um.', 'Cada toque acrescenta um número.'],
  'tel-ligar': ['Ligar', 'É o botão verde que faz a ligação.', 'Toque depois de digitar o número.', 'Para terminar, toque em Desligar.'],
  'app-simulado': ['Aplicativo', 'Este aplicativo é só uma simulação no protótipo.', 'Use os botões Voltar ou Início lá embaixo para sair.', 'Num celular de verdade, o aplicativo abriria aqui.'],
};

const GUIAS = [
  { id: 'wa-enviar', app: 'whatsapp', titulo: 'Enviar uma mensagem', tela: () => ['app', { id: 'whatsapp' }], passos: [
    ['#wa-c0', 'Cada linha é uma conversa. Para mandar mensagem para alguém da lista, toque no nome da pessoa, por exemplo "Filha Ana".'],
    ['#wa-novo', 'Se a pessoa não estiver na lista, toque neste botão verde, "Nova conversa", e escolha o contato.'],
    ['#wa-busca', 'Se a lista estiver grande, toque na lupa e escreva o nome da pessoa para achar mais rápido.']] },
  { id: 'wa-procurar', app: 'whatsapp', titulo: 'Procurar uma conversa', tela: () => ['app', { id: 'whatsapp' }], passos: [
    ['#wa-busca', 'Toque na lupa, "Procurar". Vai aparecer um espaço para escrever.'],
    ['#wa-lista', 'Escreva o nome da pessoa. A lista mostra só as conversas com esse nome. Depois toque na conversa.']] },
  { id: 'cam-foto', app: 'camera', titulo: 'Tirar uma foto', tela: () => ['app', { id: 'camera' }], passos: [
    ['#cam-visor', 'Este quadro mostra o que a câmera está vendo. Aponte o celular para o que você quer fotografar.'],
    ['#cam-disparo', 'Toque uma vez neste botão redondo para tirar a foto. Segure o celular firme.'],
    ['#cam-miniatura', 'Aqui aparece quantas fotos você tirou. Elas ficam guardadas na Galeria.']] },
  { id: 'cam-virar', app: 'camera', titulo: 'Virar a câmera para você', tela: () => ['app', { id: 'camera' }], passos: [
    ['#cam-virar', 'Toque em "Virar" para usar a câmera da frente e se fotografar. Toque de novo para voltar à câmera de trás.']] },
  { id: 'tel-ligar', app: 'telefone', titulo: 'Fazer uma ligação', tela: () => ['app', { id: 'telefone' }], passos: [
    ['#tel-num', 'Aqui aparece o número que você digitar. Confira antes de ligar.'],
    ['#tel-teclado', 'Toque nos números, um por um. Se errar, use o botão "Apagar".'],
    ['#tel-ligar', 'Depois toque no botão verde, "Ligar". Para terminar a ligação, toque em "Desligar".']] },
  { id: 'f-evento', titulo: 'Adicionar remédio, exame ou consulta', tela: () => ['evento', novoEvento()], passos: [
    ['#f-voz', 'Se preferir não escrever, toque aqui e fale o que quer marcar, por exemplo: "Exame de sangue na quinta às sete e meia". Eu preencho tudo e mostro para você conferir.'],
    ['#f-tipo', 'Ou preencha com calma. Primeiro, escolha o que você quer marcar: remédio, exame, consulta ou outro.'],
    ['#f-nome', 'Depois diga qual é: qual consulta, qual exame ou qual remédio. Toque numa das sugestões ou toque no espaço branco para escrever. Esse nome aparece na sua agenda e no aviso.'],
    ['#f-data', 'Escolha o dia. Toque em "Hoje" ou "Amanhã", ou use as setas para passar os dias até chegar no dia certo.'],
    ['#f-hora', 'Escolha o horário com os botões − e +. Os de "Hora" mudam a hora; os de "Minutos" mudam os minutos.'],
    ['#f-rec', 'Diga se repete. Para um exame, deixe "Não repete". Para um remédio de todo dia, escolha "Todo dia".'],
    ['#f-revisar', 'Quando terminar, toque em "Revisar". Nada é salvo antes de você conferir e confirmar.']] },
  { id: 'alarme', titulo: 'Criar um alarme', tela: () => ['alarme', novoAlarme()], passos: [
    ['#a-nome', 'Escolha para que é o alarme, tocando numa das opções, ou escreva um nome.'],
    ['#a-hora', 'Escolha o horário com os botões − e +. O primeiro toque já coloca 08:00.'],
    ['#a-dias', 'Toque nos dias em que o alarme deve tocar, ou em "Todos os dias".'],
    ['#a-salvar', 'Toque em "Salvar alarme". Eu confiro e mostro o alarme pronto.']] },
  { id: 'memoria', titulo: 'Liberar espaço no celular', tela: () => ['memoria', {}], passos: [
    ['#m-barra', 'Esta barra mostra quanto da memória já está ocupado. Vermelho quer dizer quase cheia.'],
    ['#m-rapida', 'A "Limpeza rápida" apaga arquivos temporários que não fazem falta. É o jeito mais rápido.'],
    ['#m-categoria', 'A "Limpeza por categoria" mostra fotos, vídeos, cópias repetidas e aplicativos. Eu já marco sugestões; você só confere.']] },
  { id: 'busca', titulo: 'Pesquisar algo falando', tela: () => ['busca', {}], passos: [
    ['#b-voz', 'Toque no microfone e faça sua pergunta falando, do jeito que você falaria com uma pessoa.'],
    ['#b-campo', 'Se preferir, escreva aqui e toque em "Procurar". Eu procuro nos contatos, no Google e no YouTube.']] },
  { id: 'visual', titulo: 'Mudar o tamanho da letra e as cores', tela: () => ['visual', {}], passos: [
    ['#v-atual', 'Aqui você vê como a tela está agora: blocos, cores, letra e trava.'],
    ['#v-guiado', 'Toque em "Ajuste guiado". Eu mostro duas opções lado a lado e você escolhe a que enxerga melhor.']] },
];

const H = { aberta: false };
function medir(el) {
  const c = $('#cel').getBoundingClientRect(), r = el.getBoundingClientRect();
  return { x: (r.left - c.left) / ESC, y: (r.top - c.top) / ESC, w: r.width / ESC, h: r.height / ESC };
}
function recorte(r, A) {
  const x = Math.max(r.x, A.x), y = Math.max(r.y, A.y);
  return { x, y, w: Math.min(r.x + r.w, A.x + A.w) - x, h: Math.min(r.y + r.h, A.y + A.h) - y };
}
function alvosVisiveis() {
  const tela = telaAtual(); if (!tela) return [];
  const Ar = medir($('#telas'));
  const els = $$('[data-help]', tela).filter(el => el.getClientRects().length);
  return els.filter(el => !els.some(o => o !== el && el.contains(o)))
    .map(el => ({ el, r: medir(el) }))
    .filter(o => o.r.w > 0 && o.r.y + o.r.h > Ar.y + 6 && o.r.y < Ar.y + Ar.h - 6)
    .map(o => ({ ...o, r: recorte(o.r, Ar) }));
}
function mascara(rects) {
  const aj = $('#ajuda'), W = aj.clientWidth, Hh = aj.clientHeight;
  $('#aj-mask').setAttribute('viewBox', `0 0 ${W} ${Hh}`);
  $('#aj-mask').innerHTML = `<defs><mask id="aj-mk"><rect width="${W}" height="${Hh}" fill="white"/>${rects.map(r => `<rect x="${r.x - 5}" y="${r.y - 5}" width="${r.w + 10}" height="${r.h + 10}" rx="6" fill="black"/>`).join('')}</mask></defs>
    <rect width="${W}" height="${Hh}" fill="rgba(0,0,0,.8)" mask="url(#aj-mk)"/>`;
}
const furoEstilo = r => `left:${r.x - 5}px;top:${r.y - 5}px;width:${r.w + 10}px;height:${r.h + 10}px`;
// Folha inferior: compacta (uma linha + botões pequenos) no overlay e no fim;
// alta só para listas de escolha (apps, funções, guias de um app).
function folha(html, compacta = false) {
  const f = $('#aj-folha'); f.innerHTML = html; f.hidden = false; f.scrollTop = 0;
  f.classList.toggle('compacta', compacta);
  $('#aj-cartao').hidden = true;
}
// Cartão ancorado num elemento da tela (explicação e passo do guia): rola a
// tela para o alvo ficar no topo e põe o cartão logo abaixo (ou acima, se não
// couber), recortando a máscara só em volta do alvo.
function cartaoNoAlvo(el, html, foco) {
  const tela = telaAtual(), c = $('#aj-cartao');
  $('#aj-folha').hidden = true;
  c.innerHTML = html; c.hidden = false; c.style.top = '0px';
  const ch = c.offsetHeight;
  if (el && tela) {
    const er = el.getBoundingClientRect(), tr = tela.getBoundingClientRect();
    const altAlvo = er.height / ESC, altTela = tr.height / ESC;
    const desejado = altAlvo + ch + 40 <= altTela ? 12 : Math.max(12, (altTela - altAlvo) / 2);
    tela.scrollTop += (er.top - tr.top) / ESC - desejado;
  }
  requestAnimationFrame(() => {
    const Hh = $('#ajuda').clientHeight;
    let r = null;
    if (el) { r = recorte(medir(el), medir($('#telas'))); mascara([r]); $('#aj-furos').innerHTML = `<div class="furo fixo" style="${furoEstilo(r)}"></div>`; }
    else { mascara([]); $('#aj-furos').innerHTML = ''; }
    let top;
    if (!r) top = (Hh - ch) / 2;
    else if (r.y + r.h + 14 + ch <= Hh - 8) top = r.y + r.h + 14;
    else if (r.y - 14 - ch >= 8) top = r.y - 14 - ch;
    else top = Hh - ch - 8;
    c.style.top = Math.max(8, Math.min(Hh - ch - 8, top)) + 'px';
    if (!RM.matches) { c.classList.remove('entra-continuum'); void c.offsetWidth; c.classList.add('entra-continuum'); }
    $(foco, c)?.focus({ preventScroll: true });
  });
}

function abrirAjuda() {
  if (H.aberta) return;
  H.aberta = true; pulsoTut = false;
  $('#ajuda').hidden = false;
  atualizarAjudaBtn();
  ajOverlay();
}
function fecharAjuda() {
  H.aberta = false; H.modo = null; H.guia = null;
  $('#ajuda').hidden = true; $('#aj-furos').innerHTML = '';
  atividade(); atualizarAjudaBtn();
}
function ajOverlay(manterFolha) {
  H.modo = 'overlay';
  const alvos = alvosVisiveis(); H.alvos = alvos;
  mascara(alvos.map(a => a.r));
  $('#aj-furos').innerHTML = alvos.map((a, i) => {
    const k = a.el.dataset.help, nome = k.startsWith('app:') ? appById(k.slice(4))?.nome : EXPL[k]?.[0];
    return `<button class="furo" data-h="furo" data-i="${i}" style="${furoEstilo(a.r)}" aria-label="Explicar: ${esc(nome || 'elemento')}"></button>`;
  }).join('');
  if (manterFolha) return;
  const ok = S.config;
  folha(`<p class="aj-linha">${icon('ajuda')}<span>Toque em algo destacado para entender o que é.</span></p>
    <div class="aj-bts">
      <button class="aj-bt" data-h="apps" ${ok ? '' : 'disabled'}>${icon('app')}<span>Explicar app</span></button>
      <button class="aj-bt" data-h="funcs" ${ok ? '' : 'disabled'}>${icon('tarefas')}<span>Explicar função</span></button>
      <button class="aj-bt" data-h="fechar">${icon('x')}<span>Fechar ajuda</span></button></div>`, true);
}
function ajExplicar(el) {
  H.modo = 'expl';
  const [t, a, b, c] = EXPL[el.dataset.help] || ['Elemento', 'Uma parte da tela.', 'Toque nele para usar.', 'Faz parte do que você está vendo.'];
  cartaoNoAlvo(el, `<p class="aj-tit">${t}</p>
    <h3 class="aj-h">O que é</h3><p>${a}</p><h3 class="aj-h">Como funciona</h3><p>${b}</p><h3 class="aj-h">O que significa</h3><p>${c}</p>
    <button class="btn pri" data-h="fecharExpl">${icon('check')}<span>Fechar explicação</span></button>`, '[data-h="fecharExpl"]');
}
function ajListaApps() {
  H.modo = 'overlay';
  const ids = [...porFreq(S.prio), ...outrosApps().map(a => a.id)];
  folha(`<p class="aj-tit">Qual aplicativo?</p><ul class="lista-apps">${ids.map(id => { const a = appById(id); return `<li><button class="linha-app" data-h="app" data-v="${a.id}"><span class="la-ic" style="--c:${a.cor}">${icon(a.ic)}</span><span>${a.nome}</span>${icon('seta')}</button></li>`; }).join('')}</ul>
    <button class="btn" data-h="fechar">${icon('x')}<span>Fechar ajuda</span></button>`);
}
function ajFuncionalidade(id) {
  H.modo = 'func';
  const a = appById(id), gs = GUIAS.filter(g => g.app === id);
  mascara([]); $('#aj-furos').innerHTML = '';
  folha(`<p class="aj-tit"><span class="la-ic" style="--c:${a.cor}">${icon(a.ic)}</span> ${a.nome}</p>
    <h3 class="aj-h">Para que serve</h3><p>${a.desc}</p>
    ${gs.length ? `<h3 class="aj-h">O que você quer aprender?</h3>${gs.map(g => `<button class="btn" data-h="guia" data-v="${g.id}">${icon('tarefas')}<span>${g.titulo}</span></button>`).join('')}`
      : '<p class="dica-peq">Este aplicativo ainda não tem guia passo a passo.</p>'}
    <button class="btn" data-h="fechar">${icon('x')}<span>Fechar ajuda</span></button>`);
}
function ajListaFuncs() {
  H.modo = 'overlay';
  const cur = atual().id;
  const gs = GUIAS.filter(g => !g.app).sort((a, b) => (b.tela()[0] === cur) - (a.tela()[0] === cur));
  folha(`<p class="aj-tit">Qual função?</p>${gs.map(g => `<button class="btn" data-h="guia" data-v="${g.id}">${icon('tarefas')}<span>${g.titulo}${g.tela()[0] === cur ? '<small>nesta tela</small>' : ''}</span></button>`).join('')}
    <button class="btn" data-h="fechar">${icon('x')}<span>Fechar ajuda</span></button>`);
}
async function ajIniciarGuia(gid) {
  const g = GUIAS.find(x => x.id === gid); if (!g) return;
  H.modo = 'passo'; H.guia = g; H.i = 0;
  $('#aj-folha').hidden = true; $('#aj-furos').innerHTML = ''; mascara([]);
  const [id, p] = g.tela(), e = atual();
  const mesma = e.id === id && (id !== 'app' || (e.p.id === p.id && e.p.conv == null && !e.p.novo));
  if (!mesma) { go(id, p, 'turnstile'); await anim(560); }
  if (id === 'app' && p.id === 'whatsapp' && atual().p.busca) { atual().p.busca = false; refresh(); }
  ajPasso();
}
// Passo do guia: cartão com progresso ancorado no elemento do passo.
function ajPasso() {
  const g = H.guia, [sel, txt] = g.passos[H.i], tela = telaAtual(), el = tela && $(sel, tela);
  const n = g.passos.length, ult = H.i === n - 1;
  cartaoNoAlvo(el, `<p class="passo-n">Passo ${H.i + 1} de ${n} · ${g.titulo}</p><div class="barra-prog"><i style="width:${(H.i + 1) / n * 100}%"></i></div>
    <p class="passo-txt">${txt}</p>
    <div class="lado"><button class="btn" data-h="sair">${icon('x')}<span>Sair</span></button>
    <button class="btn pri" data-h="prox">${ult ? `${icon('check')}<span>Concluir</span>` : `<span>Próximo</span>${icon('seta')}`}</button></div>`, '[data-h="prox"]');
}
// Fim da explicação ou do guia: a tela volta a aparecer inteira e uma barra
// compacta oferece "Entender outra coisa" ou "Fechar ajuda".
function ajFim() {
  H.modo = 'fim'; H.guia = null;
  $('#aj-mask').innerHTML = ''; $('#aj-furos').innerHTML = '';
  folha(`<p class="aj-linha">${icon('check')}<span><strong>Pronto!</strong> Quer entender mais alguma coisa?</span></p>
    <div class="aj-bts dois">
      <button class="aj-bt pri" data-h="novo">${icon('ajuda')}<span>Entender outra coisa</span></button>
      <button class="aj-bt" data-h="fechar">${icon('x')}<span>Fechar ajuda</span></button></div>`, true);
}
async function cliqueAjuda(ev) {
  const b = ev.target.closest('[data-h]'); if (!b || b.disabled) return;
  const h = b.dataset.h, v = b.dataset.v;
  if (h === 'furo') {
    const a = H.alvos[+b.dataset.i]; if (!a) return;
    if (a.el.dataset.app) ajFuncionalidade(a.el.dataset.app); else ajExplicar(a.el);
  }
  else if (h === 'apps') ajListaApps();
  else if (h === 'funcs') ajListaFuncs();
  else if (h === 'app') ajFuncionalidade(v);
  else if (h === 'guia') ajIniciarGuia(v);
  else if (h === 'fecharExpl') ajFim();
  else if (h === 'novo') ajOverlay();
  else if (h === 'fechar') fecharAjuda();
  else if (h === 'sair') ajFim();
  else if (h === 'prox') {
    await proc('', 450);
    if (H.i < H.guia.passos.length - 1) { H.i++; ajPasso(); } else ajFim();
  }
}

/* Botão de ajuda: sempre visível no launcher; nos apps simulados só aparece
   após 8 s sem toque. Na inatividade ele pulsa e mostra "Precisa de ajuda?". */
let tInat = null, inativo = false;
function atividade() {
  if (inativo) { inativo = false; atualizarAjudaBtn(); }
  clearTimeout(tInat);
  tInat = setTimeout(() => { inativo = true; atualizarAjudaBtn(); }, 8000);
}
function atualizarAjudaBtn() {
  const b = $('#btn-ajuda'), e = atual();
  const app = e && T[e.id]?.app;
  b.hidden = H.aberta || (app && !inativo);
  b.classList.toggle('pulsa-ajuda', !H.aberta && (inativo || pulsoTut));
  $('#balao').hidden = H.aberta || !inativo;
}

function fecharCamadas() {
  if (!$('#voz').hidden || !$('#proc').hidden) return true;
  if (!$('#dialogo').hidden) return true; // diálogos exigem uma resposta
  if (H.aberta) { fecharAjuda(); return true; }
  return false;
}

/* Laço de 200 ms: hora da barra de status, timer e visor do cronômetro. */
function tick() {
  const d = new Date();
  $('#hora').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const t = S.timer, e = atual();
  if (t?.ativo) {
    const r = restTimer();
    if (e?.id === 'timerRun') {
      const o = $('#t-rest'), an = $('#t-anel');
      if (o) o.textContent = fmtRest(r);
      if (an) an.setAttribute('stroke-dashoffset', CIRC * (1 - r / t.total));
    }
    if (r <= 0) {
      t.ativo = false; t.esgotou = true; som('alarme');
      if (e?.id === 'timerRun') refresh();
      else dialogo({ titulo: 'Tempo esgotado!', texto: 'O timer que você iniciou chegou a zero.', botoes: [{ rotulo: 'Entendi', cls: 'pri' }] });
    }
  }
  if (S.crono.ini && e?.id === 'crono') { const v = $('#c-visor'); if (v) v.textContent = fmtCrono(cronoMs()); }
}

/* Atalhos #hash para avaliação: pulam a configuração inicial com um perfil
   padrão (blocos grandes, letra grande, apps já escolhidos). */
const ATALHOS = {
  inicio: ['inicio'], agenda: ['agenda'], memoria: ['memoria'], relogio: ['relogio'], visual: ['visual'],
  organizar: ['organizar'], busca: ['busca'], ajuda: ['app', { id: 'whatsapp' }],
};
function resetCamadas() {
  ['#dialogo', '#voz', '#proc'].forEach(s => { $(s).hidden = true; });
  if (H.aberta) fecharAjuda();
  pulsoTut = false;
}
function aplicarHash(h) {
  h = (h || '').replace(/^#/, '');
  if (h === 'reiniciar') {
    S = novoEstado(); resetCamadas(); aplicarTema();
    history.replaceState(null, '', location.pathname + location.search);
    go('aceite', {}, 'troca', { raiz: true });
    return true;
  }
  const a = ATALHOS[h]; if (!a) return false;
  S = novoEstado(); perfilPadrao(); resetCamadas(); aplicarTema();
  S.stack = [{ id: 'inicio', p: {} }];
  if (a[0] === 'inicio') mostrar('troca'); else go(a[0], { ...(a[1] || {}) }, 'troca');
  return true;
}

/* Escala da moldura no desktop. Medidas da ajuda são divididas por ESC. */
function escala() {
  const movel = matchMedia('(max-width: 700px)').matches;
  ESC = movel ? 1 : Math.min(1, (innerHeight - 32) / 860);
  document.documentElement.style.setProperty('--esc', ESC);
  if (H.aberta) { if (H.modo === 'passo') ajPasso(); else if (H.modo === 'overlay') ajOverlay(true); }
}

/* Inicialização e eventos globais (delegação de cliques, efeito de toque,
   inatividade, teclado, atalhos). */
function iniciar() {
  S = novoEstado();
  aplicarTema();
  escala();
  addEventListener('resize', escala);
  const cel = $('#cel');

  document.addEventListener('pointerdown', ev => {
    audio();
    if (!ev.target.closest('#btn-ajuda')) atividade();
    const el = ev.target.closest('.tile,.btn,.chip,.amostra,.ind-op,.item-check,.linha-app,.wa-conv,.tecla,.st-bt,.faixa,.barra-info,.linha-outros,.mic-grande,.cam-disparo,.bt-manter,.bt-excluir');
    if (el && !el.disabled && !RM.matches) {
      const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width - 0.5;
      el.style.setProperty('--tilt', (x * 6).toFixed(2) + 'deg');
      el.classList.add('press');
    }
  });
  const solta = () => $$('.press').forEach(x => x.classList.remove('press'));
  document.addEventListener('pointerup', solta);
  document.addEventListener('pointercancel', solta);
  document.addEventListener('keydown', ev => {
    atividade();
    if (ev.key === 'Escape') { if (H.aberta) fecharAjuda(); }
  });

  cel.addEventListener('click', ev => {
    if (ev.target.closest('#ajuda,#dialogo,#voz,#proc')) return;
    const b = ev.target.closest('[data-a]');
    if (b) { if (b.disabled) return; const f = A[b.dataset.a]; if (f) Promise.resolve(f(b.dataset.v, b, ev)).catch(console.error); return; }
    const tela = ev.target.closest('.tela');
    if (tela && !ev.target.closest('input,label,a')) T[atual().id]?.fora?.(ev);
  });
  cel.addEventListener('input', ev => { const n = ev.target.dataset?.in; if (n && INP[n]) INP[n](ev.target.value, ev.target); });
  cel.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && ev.target.dataset?.enter) { ev.preventDefault(); A[ev.target.dataset.enter]?.(); }
  });

  $('#ajuda').addEventListener('click', ev => { cliqueAjuda(ev).catch(console.error); });
  $('#ajuda').addEventListener('wheel', ev => {
    if (H.modo !== 'overlay' || ev.target.closest('#aj-folha')) return;
    const t = telaAtual(); if (!t) return;
    ev.preventDefault(); t.scrollTop += ev.deltaY;
    requestAnimationFrame(() => ajOverlay(true));
  }, { passive: false });
  // arrastar o dedo sobre a máscara rola a tela de baixo (sem isso, no celular,
  // elementos fora da área visível não poderiam ser escolhidos)
  let toqueY = null;
  $('#ajuda').addEventListener('touchstart', ev => {
    toqueY = H.modo === 'overlay' && !ev.target.closest('#aj-folha') ? ev.touches[0].clientY : null;
  }, { passive: true });
  $('#ajuda').addEventListener('touchmove', ev => {
    if (toqueY == null) return;
    const t = telaAtual(); if (!t) return;
    ev.preventDefault();
    const y = ev.touches[0].clientY; t.scrollTop += (toqueY - y) / ESC; toqueY = y;
    requestAnimationFrame(() => ajOverlay(true));
  }, { passive: false });
  $('#btn-ajuda').addEventListener('click', () => { audio(); abrirAjuda(); });
  $('#nav-voltar').addEventListener('click', voltar);
  $('#nav-inicio').addEventListener('click', irInicio);

  $$('[data-atalho]').forEach(a => a.addEventListener('click', ev => {
    ev.preventDefault();
    const h = a.dataset.atalho;
    aplicarHash(h);
    if (h !== 'reiniciar') history.replaceState(null, '', '#' + h);
  }));
  addEventListener('hashchange', () => aplicarHash(location.hash));

  if (!aplicarHash(location.hash)) go('aceite', {}, 'troca', { raiz: true });
  setInterval(tick, 200); tick();
  atividade();
}
document.addEventListener('DOMContentLoaded', iniciar);
