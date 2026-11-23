import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center">
      <h1 className="text-5xl font-bold">404</h1>

      <p className="mt-3">Page introuvable</p>

      <Link to="/login" className="text-olive-600 mt-4">
        Retour à la connexion
      </Link>
    </div>
  );
}