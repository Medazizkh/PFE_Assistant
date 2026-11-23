export default function LibraryLogo({ className = '' }) {
  return (
    <img
      src="/academie-militaire-logo.png"
      alt="Emblème de la bibliothèque numérique de l’Académie militaire"
      width="1254"
      height="1254"
      decoding="async"
      className={`library-logo ${className}`}
    />
  );
}
