import PasswordLink from '../auth/PasswordLink';

import { useEffect, useRef, useState } from "react";
import { Link } from 'react-router-dom';
import { sendChatMessage } from "../api/chat.api.js";
import { revealWords } from '../utils/revealWords';
import { useAuth } from "../auth/useAuth";
import LogoutButton from "../auth/LogoutButton";
import LibraryBrand from "../components/LibraryBrand";
import LibraryLogo from '../components/LibraryLogo';
import { listConversations, createConversation, getConversationMessages, deleteConversation } from "../api/conversations.api";
import {
  BookOpen,
  Send,
  Plus,
  MessageSquare,
  Search,
  Copy,
  Check,
  ArrowDown,
  X,
  LoaderCircle,
  Menu,
  User,
  Library,
  PanelLeftClose,
  Trash2,
} from "lucide-react";

const welcome = [{ role: "assistant", content: "Bonjour ! Comment puis-je vous aider ?" }];

function rememberConversation(userId, id) {
  try {
    if (id) sessionStorage.setItem(`conversation:${userId}`, id);
    else sessionStorage.removeItem(`conversation:${userId}`);
  } catch { /* The chat still works if browser storage is unavailable. */ }
}

export default function Chat() {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Bienvenue à la bibliothèque numérique de l’Académie militaire. Comment puis-je accompagner vos recherches ?",
    },
  ]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [copiedMessage, setCopiedMessage] = useState(null);
  const [conversationToDelete, setConversationToDelete] = useState(null);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState("");
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const pendingRequest = useRef(null);
  const retryRequest = useRef(null);
  const messagesEnd = useRef(null);
  const messageInput = useRef(null);
  const scrollArea = useRef(null);
  const autoScroll = useRef(true);
  const mobileMenuButton = useRef(null);
  const sidebar = useRef(null);
  const deleteDialog = useRef(null);
  const copyTimer = useRef(null);
  const messageTooLong = new TextEncoder().encode(message.trim()).length > 2600;
  const emptyConversation = !messages.some((entry) => entry.id || entry.role === 'user');
  const visibleConversations = conversations.filter((entry) => entry.title.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')));

  useEffect(() => {
    if (!messageInput.current) return;
    messageInput.current.style.height = 'auto';
    messageInput.current.style.height = `${Math.min(messageInput.current.scrollHeight, 176)}px`;
  }, [message]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 48rem)');
    const onResize = () => { if (media.matches) setMobileSidebarOpen(false); };
    media.addEventListener('change', onResize);
    return () => media.removeEventListener('change', onResize);
  }, []);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const menuButton = mobileMenuButton.current;
    const sidebarElement = sidebar.current;
    const focusable = () => [...sidebar.current.querySelectorAll('button:not(:disabled), input, a[href]')];
    focusable()[0]?.focus();
    function handleKey(event) {
      if (deleteDialog.current?.open) return;
      if (event.key === 'Escape') setMobileSidebarOpen(false);
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0];
      const last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || sidebarElement?.contains(document.activeElement)) menuButton?.focus();
      });
    };
  }, [mobileSidebarOpen]);

  function focusComposer() { requestAnimationFrame(() => messageInput.current?.focus()); }

  async function copyMessage(content, key) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessage(key);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedMessage(null), 2000);
    } catch { setError('La copie est indisponible. Vous pouvez sélectionner le texte du message.'); }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadHistory() {
      try {
        const items = await listConversations({ signal: controller.signal });
        let saved;
        try { saved = sessionStorage.getItem(`conversation:${user.id}`); } catch { /* Optional browser storage. */ }
        const selected = items.find((item) => item.id === saved) || items[0];
        const data = selected ? await getConversationMessages(selected.id, { signal: controller.signal }) : null;
        if (controller.signal.aborted) return;
        setConversations(items);
        setConversationId(selected?.id || null);
        setMessages(data?.messages.length ? data.messages : welcome);
        rememberConversation(user.id, selected?.id);
      } catch (err) {
        if (!controller.signal.aborted) {
          if (err.response?.status === 401) window.location.assign('/login');
          else setHistoryError('Impossible de charger les conversations. Rechargez la page pour réessayer.');
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingHistory(false);
      }
    }
    loadHistory();
    return () => controller.abort();
  }, [user.id]);

  useEffect(() => () => pendingRequest.current?.abort(), []);
  useEffect(() => {
    if (autoScroll.current) messagesEnd.current?.scrollIntoView({ behavior: "smooth", block: 'end' });
  }, [messages, isSending]);

  const sendMessage = async () => {
    if (!message.trim() || messageTooLong || pendingRequest.current || isLoadingHistory || historyError) return;
    autoScroll.current = true;

    const userMessage = {
      role: "user",
      content: message.trim(),
    };

    const previousMessages = messages;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setMessages([...messages, userMessage]);
    setMessage("");
    setError("");
    setIsSending(true);
    try {
      let id = conversationId;
      if (!id) {
        const created = await createConversation();
        id = created.id;
        setConversationId(id);
        rememberConversation(user.id, id);
        setConversations((items) => [created, ...items]);
      }
      if (!retryRequest.current || retryRequest.current.conversationId !== id || retryRequest.current.message !== userMessage.content) {
        retryRequest.current = { conversationId: id, requestId: crypto.randomUUID(), message: userMessage.content };
      }
      const data = await sendChatMessage(retryRequest.current, {
        signal: controller.signal,
      });
      // Reload the source of truth: also reconciles a response that arrived after an earlier cancellation.
      const saved = await getConversationMessages(id);
      setConversations((items) => [data.conversation, ...items.filter((item) => item.id !== id)]);
      retryRequest.current = null;
      const answer = saved.messages.at(-1);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (answer?.role === 'assistant' && !reducedMotion && !controller.signal.aborted) {
        const preceding = saved.messages.slice(0, -1);
        setIsTyping(true);
        await revealWords(answer.content, (content) => {
          setMessages([...preceding, { ...answer, content }]);
        }, { signal: controller.signal });
      }
      // The saved answer stays complete, including when the animation is skipped.
      setMessages(saved.messages);
    } catch (err) {
      if (err.response?.status === 401) {
        window.location.assign("/login");
        return;
      }
      setMessages(previousMessages);
      let errorMessage = err.response?.data?.error || "Impossible de joindre le backend.";
      if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT") {
        errorMessage = "Le serveur a mis trop de temps à répondre.";
      }
      if (controller.signal.aborted) errorMessage = "Envoi annulé.";
      setError(errorMessage);
      setMessage((current) => current || userMessage.content);
    } finally {
      pendingRequest.current = null;
      setIsSending(false);
      setIsTyping(false);
    }
  };

  const newChat = async () => {
    if (isSending || isLoadingHistory) return;
    setIsLoadingHistory(true);
    try {
      const created = await createConversation();
      setConversations((items) => [created, ...items]);
      setConversationId(created.id);
      rememberConversation(user.id, created.id);
      setMessages(welcome);
      setMessage("");
      setError("");
      setHistoryError("");
      retryRequest.current = null;
      setMobileSidebarOpen(false);
      autoScroll.current = true;
      focusComposer();
    } catch (err) { setError(err.response?.data?.error || 'Création impossible.'); }
    finally { setIsLoadingHistory(false); }
  };

  const openConversation = async (id) => {
    if (isSending || isLoadingHistory) return;
    setIsLoadingHistory(true);
    try {
      const data = await getConversationMessages(id);
      setConversationId(id);
      rememberConversation(user.id, id);
      setMessages(data.messages.length ? data.messages : welcome);
      setMessage("");
      setError("");
      retryRequest.current = null;
      setMobileSidebarOpen(false);
      autoScroll.current = true;
      focusComposer();
    } catch (err) { setError(err.response?.data?.error || 'Chargement impossible.'); }
    finally { setIsLoadingHistory(false); }
  };

  const removeConversation = async (item) => {
    if (isSending || isLoadingHistory) return;
    deleteDialog.current.close();
    setIsLoadingHistory(true);
    try {
      await deleteConversation(item.id);
      setConversations((items) => items.filter((entry) => entry.id !== item.id));
      if (conversationId === item.id) {
        setConversationId(null);
        rememberConversation(user.id, null);
        setMessages(welcome);
        setMessage("");
        retryRequest.current = null;
      }
      setError("");
    } catch (err) { setError(err.response?.data?.error || 'Suppression impossible.'); }
    finally { setIsLoadingHistory(false); }
  };

  return (
    <div className="chat-page relative flex h-dvh overflow-hidden bg-slate-50 text-slate-800">

      {/* SIDEBAR */}
      {mobileSidebarOpen && <div onClick={() => setMobileSidebarOpen(false)} className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-sm md:hidden" aria-hidden="true" />}
        <aside ref={sidebar} id="chat-sidebar" role={mobileSidebarOpen ? 'dialog' : undefined} aria-modal={mobileSidebarOpen || undefined} aria-label="Conversations et compte" className={`library-sidebar ${mobileSidebarOpen ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-40 w-80 max-w-[88vw] shrink-0 flex-col border-r md:static md:max-w-none ${sidebarOpen ? 'md:flex' : 'md:hidden'}`}>

          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-5">
            <LibraryBrand dark />

            <button
              onClick={() => {
                if (window.matchMedia('(min-width: 48rem)').matches) setSidebarOpen(false);
                setMobileSidebarOpen(false);
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              aria-label="Fermer la barre latérale"
            >
              <PanelLeftClose size={19} />
            </button>
          </div>

          <div className="p-4">
            <button
              onClick={newChat}
              disabled={isSending || isLoadingHistory}
              className="chat-new-button flex w-full items-center justify-center gap-2 rounded-xl bg-olive-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-olive-700"
            >
              <Plus size={18} />
              Nouvelle conversation
            </button>
          </div>

          <div className="px-4 pb-3">
            <label htmlFor="conversation-search" className="sr-only">Rechercher une conversation</label>
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 focus-within:border-olive-300">
              <Search size={16} className="shrink-0 text-slate-400" />
              <input id="conversation-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un échange…" className="min-w-0 w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-400" />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
            <p className="library-history-label mb-3 flex items-center justify-between font-semibold uppercase">
              <span>Vos conversations</span><span>{conversations.length}</span>
            </p>

            {historyError && <p role="alert" className="text-sm text-red-600">{historyError}</p>}
            {isLoadingHistory && <p role="status" className="text-sm text-slate-500">Chargement…</p>}
            {!isLoadingHistory && !historyError && !conversations.length && <p className="text-sm text-slate-500">Aucune conversation.</p>}
            {!isLoadingHistory && conversations.length > 0 && !visibleConversations.length && <p role="status" className="py-4 text-sm text-slate-400">Aucun échange ne correspond à votre recherche.</p>}
            {visibleConversations.map((item) => (
              <div key={item.id} className={`group mb-2 flex items-center rounded-lg transition ${item.id === conversationId ? 'bg-olive-50 text-olive-700' : 'text-slate-600 hover:bg-white/5'}`}>
                <button type="button" disabled={isSending || isLoadingHistory} onClick={() => openConversation(item.id)} aria-current={item.id === conversationId ? 'true' : undefined} title={item.title} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-3 text-left text-sm disabled:opacity-50">
                  <MessageSquare size={17} className="shrink-0" />
                  <span className="min-w-0"><span className="block truncate font-medium">{item.title}</span><span className="mt-1 block text-[11px] opacity-65">{new Date(item.updated_at).toLocaleDateString('fr-TN', { day: 'numeric', month: 'short' })}</span></span>
                </button>
                <button type="button" disabled={isSending || isLoadingHistory} onClick={() => { setConversationToDelete(item); deleteDialog.current.showModal(); }} aria-label={`Supprimer ${item.title}`} title="Supprimer la conversation" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg opacity-60 hover:bg-white/10 hover:text-red-300 hover:opacity-100 focus-visible:opacity-100 disabled:opacity-30"><Trash2 size={16} /></button>
              </div>
            ))}
          </div>

          <div className="mt-auto border-t border-slate-100 p-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <div className="rounded-full bg-olive-100 p-2 text-olive-600">
                <User size={19} />
              </div>
              <div>
                <p className="text-sm font-semibold">{user?.name}</p>
                <p className="text-xs text-slate-400">{user?.role === 'admin' ? 'Administrateur' : 'Espace lecteur'}</p>
              </div>
            </div>
            <Link to="/documents" className="my-3 flex items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2.5 text-sm font-medium text-olive-100 hover:bg-white/10"><Library size={16} />Consulter les documents</Link>
            {user?.role === 'admin' && <Link to="/dashboard" className="my-3 block rounded-lg border border-olive-300 px-3 py-2 text-center text-sm font-medium text-olive-700 hover:bg-olive-50">Administration des comptes</Link>}
            <PasswordLink /><LogoutButton />
          </div>
        </aside>

      {/* MAIN CHAT */}
      <main inert={mobileSidebarOpen || undefined} className="flex min-w-0 flex-1 flex-col">

        {/* HEADER */}
        <header className="library-chat-header flex h-18 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button ref={mobileMenuButton} type="button" onClick={() => setMobileSidebarOpen(true)} aria-label="Ouvrir les conversations" aria-controls="chat-sidebar" aria-expanded={mobileSidebarOpen} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 md:hidden"><Menu size={21} /></button>
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 md:flex"
                aria-label="Ouvrir la barre latérale"
              >
                <Menu size={21} />
              </button>
            )}

            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                {conversations.find((item) => item.id === conversationId)?.title || 'Assistant documentaire'}
              </h1>
              <p className="chat-status mt-1 text-xs text-slate-500">
                {isSending ? 'Réponse en cours…' : 'Vos échanges sont enregistrés'}
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 rounded-md border border-olive-100 bg-olive-50 px-3 py-2 text-xs font-medium text-olive-700 sm:flex">
            <Library size={14} />
            Bibliothèque numérique
          </div>
        </header>

        {/* MESSAGES */}
        <section ref={scrollArea} onScroll={(event) => {
          const area = event.currentTarget;
          const nearBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 100;
          autoScroll.current = nearBottom;
          setAwayFromBottom(!nearBottom);
        }} aria-label="Messages de la conversation" aria-busy={isLoadingHistory} className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-8 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-7">

            {isLoadingHistory ? (
              <div role="status" className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500"><LoaderCircle size={20} className="animate-spin" />Chargement de la conversation…</div>
            ) : emptyConversation && !isSending ? (
              <div className="chat-welcome mx-auto max-w-xl py-8 text-center sm:py-14">
                <LibraryLogo className="library-welcome-seal" />
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.2em] text-olive-600">Académie militaire · Bibliothèque numérique</p>
                <h2 className="text-3xl text-slate-900 sm:text-4xl">Votre prochaine recherche<br /><em>commence ici.</em></h2>
                <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-500">Formulez votre question ou choisissez un point de départ. Retrouvez ensuite cet échange dans vos conversations.</p>
                <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
                  {['Comment structurer une recherche bibliographique ?', 'Explique la différence entre une source primaire et secondaire.'].map((suggestion) => (
                    <button type="button" key={suggestion} onClick={() => { setMessage(suggestion); focusComposer(); }} className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700 transition hover:border-olive-400 hover:bg-olive-50">{suggestion}<span className="mt-2 block text-xs font-semibold text-olive-600">Utiliser cette question →</span></button>
                  ))}
                </div>
              </div>
            ) : null}

            {!isLoadingHistory && !emptyConversation && messages.map((msg, index) => (
              <div
                key={index}
                className={`flex items-start gap-2 sm:gap-3 ${
                  msg.role === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    msg.role === "assistant"
                      ? "bg-olive-600 text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <BookOpen size={20} />
                  ) : (
                    <User size={20} />
                  )}
                </div>

                <div
                  className={`min-w-0 max-w-[88%] sm:max-w-[85%] ${msg.role === 'user' ? 'text-right' : ''}`}
                >
                  <p className="mb-2 text-[11px] font-semibold text-slate-500">{msg.role === 'assistant' ? 'Assistant documentaire' : 'Vous'}</p>
                  <div className={`whitespace-pre-wrap wrap-anywhere rounded-2xl px-4 py-3 text-left text-[15px] leading-7 sm:px-5 sm:py-4 ${
                    msg.role === "assistant"
                      ? "library-message rounded-tl-sm bg-white"
                      : "rounded-tr-sm bg-olive-600 text-white"
                  }`}>
                  {msg.content}
                  {isTyping && index === messages.length - 1 && <span aria-hidden="true" className="ml-1 inline-block h-4 w-0.5 translate-y-0.5 bg-olive-600 motion-safe:animate-pulse" />}
                  </div>
                  {msg.role === 'assistant' && <button type="button" disabled={isTyping && index === messages.length - 1} onClick={() => copyMessage(msg.content, msg.id || index)} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-olive-700" aria-label="Copier la réponse">{copiedMessage === (msg.id || index) ? <Check size={13} /> : <Copy size={13} />}{copiedMessage === (msg.id || index) ? 'Copié' : 'Copier'}</button>}
                </div>
              </div>
            ))}
            {isSending && !isTyping && <div role="status" className="flex items-center gap-3 rounded-xl border border-olive-100 bg-olive-50 px-4 py-4 text-sm text-olive-700"><LoaderCircle size={18} className="animate-spin" />L’assistant prépare sa réponse…</div>}
            <div ref={messagesEnd} />

          </div>
        </section>

        {/* INPUT */}
        <footer className="library-composer relative shrink-0 px-3 pb-3 pt-3 sm:px-6 sm:pb-5 sm:pt-4">
          {awayFromBottom && <button type="button" onClick={() => { autoScroll.current = true; messagesEnd.current?.scrollIntoView({ behavior: 'smooth' }); }} className="absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 shadow-md"><ArrowDown size={14} />Derniers messages</button>}
          <div className="mx-auto max-w-3xl">
            {error && <div role="alert" className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><p>{error}</p><button type="button" onClick={() => setError('')} aria-label="Fermer le message d’erreur" className="shrink-0 p-1"><X size={15} /></button></div>}
            {messageTooLong && <p id="message-length-error" role="alert" className="mb-2 text-sm text-red-600">Votre message est trop long pour le modèle. Raccourcissez-le avant l’envoi.</p>}
            <div className="flex items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm focus-within:border-olive-400">

              <textarea
                ref={messageInput}
                aria-label="Votre message"
                aria-describedby={messageTooLong ? 'message-length-error' : 'composer-help'}
                aria-invalid={messageTooLong}
                maxLength={2600}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Écrivez votre question…"
                rows={1}
                className="max-h-44 min-h-12 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-2 py-3 text-[15px] leading-6 outline-none placeholder:text-slate-400"
              />

              {isSending ? <button type="button" onClick={() => pendingRequest.current?.abort()} className="flex h-12 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-700 hover:bg-slate-200" aria-label={isTyping ? 'Afficher la réponse complète' : 'Arrêter la réponse'}><span className="h-3 w-3 rounded-sm bg-current" /><span className="hidden sm:inline">{isTyping ? 'Tout afficher' : 'Arrêter'}</span></button> : <button
                type="button"
                onClick={sendMessage}
                disabled={!message.trim() || messageTooLong || isLoadingHistory || Boolean(historyError)}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-olive-600 text-white transition hover:bg-olive-700 disabled:cursor-not-allowed disabled:opacity-40"
                title="Envoyer"
                aria-label="Envoyer le message"
              >
                <Send size={18} />
              </button>}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-slate-500"><p id="composer-help"><span className="hidden sm:inline">Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne</span><span className="sm:hidden">Maj + Entrée : nouvelle ligne</span></p><span>{message.length} caractères</span></div>
            <p className="mt-2 text-center text-[10px] text-slate-500">Vérifiez les informations importantes dans les sources de référence.</p>
          </div>
        </footer>

      </main>
      <dialog ref={deleteDialog} onClose={() => setConversationToDelete(null)} className="chat-delete-dialog m-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-xl backdrop:bg-slate-950/50">
        <h2 className="text-lg font-semibold">Supprimer cette conversation ?</h2>
        <p className="mt-3 break-words text-sm leading-6 text-slate-500">« {conversationToDelete?.title} » et tous ses messages seront supprimés. Cette action est définitive.</p>
        <div className="mt-6 flex justify-end gap-3"><button type="button" autoFocus onClick={() => deleteDialog.current.close()} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium hover:bg-slate-50">Conserver</button><button type="button" onClick={() => conversationToDelete && removeConversation(conversationToDelete)} className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">Supprimer</button></div>
      </dialog>
      <span role="status" className="sr-only">{copiedMessage !== null ? 'Réponse copiée dans le presse-papiers.' : ''}</span>
    </div>
  );
}


