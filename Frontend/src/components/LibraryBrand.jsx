import LibraryLogo from './LibraryLogo';

export default function LibraryBrand({ dark = false }) {
  return (
    <div className={`library-brand ${dark ? 'library-brand-dark' : ''}`}>
      <LibraryLogo className="library-brand-logo" />
      <div className="min-w-0">
        <p className="library-brand-name">Bibliothèque numérique</p>
        <p className="library-brand-subtitle">Académie militaire</p>
      </div>
    </div>
  );
}
