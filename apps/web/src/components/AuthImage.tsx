import { useImage } from '../lib/useImage';

interface Props {
  url: string;
  alt: string;
  className?: string;
}

export function AuthImage({ url, alt, className }: Props) {
  const { data, loading, error } = useImage(url);

  if (loading || (!data && !error)) {
    return (
      <div className={`flex items-center justify-center text-gray-600 bg-gray-950 ${className ?? ''}`}>
        Ladowanie obrazu...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        className={`flex items-center justify-center text-center text-sm text-red-400 bg-gray-950 px-2 ${className ?? ''}`}
      >
        {error ?? 'Nie udalo sie zaladowac obrazu.'}
      </div>
    );
  }

  return <img src={data.image.src} alt={alt} className={className} />;
}
