import { useState } from 'react';
import ImageModal from './image-modal';

type CollageProps = {
    imgs: string[];
    /** What the images show; each is described as "<label> <n>". */
    label?: string;
}

// Tailwind only generates classes it can see written out in full, so the
// grid layouts are listed as static strings rather than built from the count.
function gridClasses(count: number): string {
    if (count >= 3) return 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4';
    if (count === 2) return 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4';
    return 'grid grid-cols-1 gap-3 sm:gap-4';
}

const Collage = ({ imgs, label = 'Collage Image' }: CollageProps) => {
    const [openIndex, setOpenIndex] = useState<number | null>(null);

    if (imgs.length === 0) {
        return <div>No images to display.</div>;
    }

    const altFor = (index: number) => `${label} ${index + 1}`;

    return (
        <>
            <div>
                <div className={gridClasses(imgs.length)}>
                    {imgs.map((img, index) => (
                        <div key={index}>
                            <button
                                type="button"
                                onClick={() => setOpenIndex(index)}
                                aria-label={`View ${altFor(index)}`}
                                className="block w-full cursor-zoom-in rounded-lg"
                            >
                                <img
                                    src={img}
                                    alt={altFor(index)}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-auto w-full rounded-lg shadow-md cursor-pointer hover:opacity-90 transition-opacity"
                                />
                            </button>
                        </div>
                    ))}
                </div>
            </div>
            <ImageModal
                isOpen={openIndex !== null}
                onClose={() => setOpenIndex(null)}
                imageSrc={openIndex !== null ? imgs[openIndex] : null}
                imageAlt={openIndex !== null ? altFor(openIndex) : ''}
                onPrevious={openIndex !== null && openIndex > 0 ? () => setOpenIndex(openIndex - 1) : undefined}
                onNext={
                    openIndex !== null && openIndex < imgs.length - 1 ? () => setOpenIndex(openIndex + 1) : undefined
                }
            />
        </>
    );
}
export default Collage;
