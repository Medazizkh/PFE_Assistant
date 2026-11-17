
import { useState } from "react";
import {
  Bot,
  Send,
  Plus,
  MessageSquare,
  Paperclip,
  Menu,
  User,
  Sparkles,
  PanelLeftClose,
} from "lucide-react";

export default function Chat() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Bonjour ! Je suis votre assistant IA. Posez-moi une question sur vos documents ou votre projet.",
    },
  ]);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const sendMessage = () => {
    if (!message.trim()) return;

    const userMessage = {
      role: "user",
      content: message.trim(),
    };

    setMessages((prev) => [
      ...prev,
      userMessage,
      {
        role: "assistant",
        content:
          "Votre message a bien été reçu. Je serai connecté à Ollama pour générer une réponse prochainement.",
      },
    ]);

    setMessage("");
  };

  const newChat = () => {
    setMessages([
      {
        role: "assistant",
        content: "Nouvelle conversation ! Comment puis-je vous aider ?",
      },
    ]);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-800">

      {/* SIDEBAR */}
      {sidebarOpen && (
        <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white">

          <div className="flex items-center justify-between border-b border-slate-100 p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-600 p-2 text-white">
                <Bot size={23} />
              </div>
              <div>
                <h2 className="font-bold text-slate-900">PFE Assistant</h2>
                <p className="text-xs text-slate-400">Assistant intelligent</p>
              </div>
            </div>

            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              aria-label="Fermer la barre latérale"
            >
              <PanelLeftClose size={19} />
            </button>
          </div>

          <div className="p-4">
            <button
              onClick={newChat}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              <Plus size={18} />
              Nouvelle conversation
            </button>
          </div>

          <div className="px-4 py-2">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Historique
            </p>

            <button className="flex w-full items-center gap-3 rounded-lg bg-blue-50 px-3 py-3 text-left text-sm text-blue-700">
              <MessageSquare size={17} />
              Nouvelle discussion
            </button>
          </div>

          <div className="mt-auto border-t border-slate-100 p-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <div className="rounded-full bg-blue-100 p-2 text-blue-600">
                <User size={19} />
              </div>
              <div>
                <p className="text-sm font-semibold">Utilisateur</p>
                <p className="text-xs text-slate-400">Compte personnel</p>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* MAIN CHAT */}
      <main className="flex min-w-0 flex-1 flex-col">

        {/* HEADER */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-2 hover:bg-slate-100"
                aria-label="Ouvrir la barre latérale"
              >
                <Menu size={21} />
              </button>
            )}

            <div>
              <h1 className="font-semibold text-slate-900">
                Assistant IA
              </h1>
              <p className="text-xs text-green-600">
                ● Interface locale
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700">
            <Sparkles size={14} />
            PFE Assistant
          </div>
        </header>

        {/* MESSAGES */}
        <section className="flex-1 overflow-y-auto px-4 py-8">
          <div className="mx-auto max-w-3xl space-y-8">

            {messages.map((msg, index) => (
              <div
                key={index}
                className={`flex gap-4 ${
                  msg.role === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    msg.role === "assistant"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <Bot size={20} />
                  ) : (
                    <User size={20} />
                  )}
                </div>

                <div
                  className={`max-w-[80%] rounded-2xl px-5 py-4 text-sm leading-7 ${
                    msg.role === "assistant"
                      ? "rounded-tl-sm bg-white shadow-sm"
                      : "rounded-tr-sm bg-blue-600 text-white"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

          </div>
        </section>

        {/* INPUT */}
        <footer className="shrink-0 bg-slate-50 px-4 pb-6 pt-3">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm focus-within:border-blue-400">

              <button
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-blue-600"
                title="Joindre un fichier (à connecter)"
              >
                <Paperclip size={20} />
              </button>

              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Posez votre question..."
                rows={1}
                className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-slate-400"
              />

              <button
                onClick={sendMessage}
                disabled={!message.trim()}
                className="rounded-xl bg-blue-600 p-3 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                title="Envoyer"
              >
                <Send size={18} />
              </button>
            </div>

            <p className="mt-3 text-center text-xs text-slate-400">
              PFE Assistant peut générer des réponses incorrectes.
              Vérifiez les informations importantes.
            </p>
          </div>
        </footer>

      </main>
    </div>
  );
}