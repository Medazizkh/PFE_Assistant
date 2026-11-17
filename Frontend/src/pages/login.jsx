
import { useState } from "react";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Bot,
  ArrowRight
} from "lucide-react";

export default function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!email || !password) {
      alert("Veuillez remplir tous les champs");
      return;
    }

    setMessage("Le service de connexion n’est pas encore configuré.");
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-white">

      {/* Partie gauche */}
      <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-blue-700 to-indigo-950 p-12 text-white">

        <div className="flex items-center gap-3">
          <div className="bg-white/15 p-3 rounded-xl">
            <Bot size={30} />
          </div>
          <span className="text-2xl font-bold">
            PFE Assistant
          </span>
        </div>

        <div>
          <h1 className="text-5xl font-bold leading-tight mb-6">
            Votre assistant intelligent pour vos documents.
          </h1>

          <p className="text-blue-100 text-lg leading-relaxed">
            Consultez vos documents PDF, posez vos questions
            et obtenez des réponses intelligentes grâce à l'IA.
          </p>
        </div>

        <p className="text-blue-200 text-sm">
          © 2026 PFE Assistant. Tous droits réservés.
        </p>

      </div>

      {/* Partie droite */}
      <div className="flex items-center justify-center p-6 sm:p-12">

        <div className="w-full max-w-md">

          <div className="md:hidden flex justify-center mb-8">
            <div className="bg-blue-600 text-white p-3 rounded-xl">
              <Bot size={30} />
            </div>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-900">
              Bienvenue !
            </h2>

            <p className="text-gray-500 mt-2">
              Connectez-vous à votre compte.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-700 mb-2">
                Adresse email
              </label>

              <div className="flex items-center border border-gray-300 rounded-xl px-4 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
                <Mail size={19} className="text-gray-400" />

                <input
                  type="email"
                  id="email"
                  name="email"
                  autoComplete="username"
                  required
                  placeholder="nom@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-3 outline-none bg-transparent text-gray-800"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-700 mb-2">
                Mot de passe
              </label>

              <div className="flex items-center border border-gray-300 rounded-xl px-4 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
                <LockKeyhole size={19} className="text-gray-400" />

                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  placeholder="Votre mot de passe"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3 outline-none bg-transparent text-gray-800"
                />

                <button
                  type="button"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-gray-400 hover:text-gray-700"
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            {/* Remember / Forgot */}
            <div className="flex justify-between items-center text-sm">
              <label className="flex items-center gap-2 text-gray-600">
                <input type="checkbox" className="accent-blue-600" />
                Se souvenir de moi
              </label>

              <a href="#forgot" className="text-blue-600 hover:underline">
                Mot de passe oublié ?
              </a>
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition duration-200 shadow-lg shadow-blue-200"
            >
              Se connecter
              <ArrowRight size={18} />
            </button>

          </form>
          <p role="status" className="mt-4 text-sm text-gray-600">{message}</p>

          <p className="text-center text-gray-400 text-sm mt-8">
            PFE Assistant · Intelligence artificielle
          </p>

        </div>
      </div>
    </div>
  );
}
