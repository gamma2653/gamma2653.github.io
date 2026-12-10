import { MAIN_CONTENT_ID } from '../lib/main-content';
import SiteFooter from './site-footer';

type PageProps = {
  children: React.ReactNode;
  // className?: string;
}

const Page = ({ children }: PageProps) => {
  return (
    <div className="flex flex-1 flex-col">
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="w-full max-w-5xl mx-auto flex-1 px-4 sm:px-6 lg:px-8 py-8 sm:py-12 print:p-0 motion-safe:animate-page-in focus:outline-none"
      >
        {children}
      </main>
      <SiteFooter />
    </div>
  );
};

export default Page;
