import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import SummaryCard from '@/components/app/SummaryCard';
import ChapterModePanel from '@/components/create-book/ChapterModePanel';
import CoverField from '@/components/create-book/CoverField';
import PdfPanel from '@/components/create-book/PdfPanel';
import StartOptions from '@/components/create-book/StartOptions';
import { fieldClass, fieldHintClass, fieldLabelClass } from '@/components/create-book/fieldStyles';
import BookCardPreview from '@/components/previews/BookCardPreview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import useCreateBook from '@/hooks/useCreateBook';
import TwoColumnLayout from '@/layouts/TwoColumnLayout';

const CreateBook = () => {
  const navigate = useNavigate();
  const {
    title, setTitle, subtitle, setSubtitle, creationType, setCreationType,
    promptMode, setPromptMode, prompt, setPrompt, coverImagePreview, handleImageChange, removeImage,
    pdfSource, setPdfSource, pdfFile, handlePdfChange, pdfUrl, setPdfUrl, pdfNepali, setPdfNepali, pdfStatus,
    loading, handleCreateBook,
  } = useCreateBook();

  const selectCreationType = (type) => {
    setCreationType(type);
    if (type !== 0) setPromptMode(false); // Reset prompt mode when leaving auto-generate
  };

  return (
    <PageContent>
      <PageTitle title="Create a new book" description="Answer a few questions to personalize your book. You can change this later." />
      <TwoColumnLayout
        left={
          <form className="space-y-7" onSubmit={handleCreateBook}>
            <CoverField preview={coverImagePreview} onChange={handleImageChange} onRemove={removeImage} />

            <div>
              <label htmlFor="book-title" className={fieldLabelClass}>Book title</label>
              <Input
                id="book-title"
                name="book-title"
                type="text"
                required
                className={`mt-2 ${fieldClass}`}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Lily's Journey, My Book, etc."
              />
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <label htmlFor="book-subtitle" className={fieldLabelClass}>Subtitle (optional)</label>
                <span className={fieldHintClass}>A short phrase to add flavor.</span>
              </div>
              <Input
                id="book-subtitle"
                name="book-subtitle"
                type="text"
                className={`mt-2 ${fieldClass}`}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="A cozy story about bedtime adventures"
              />
            </div>

            <StartOptions value={creationType} onSelect={selectCreationType} />

            {/* Layout Selection */}
            {/*<div>*/}
            {/*  <label*/}
            {/*    htmlFor="layout-mode"*/}
            {/*    className="text-xs font-semibold text-app-gray-600 uppercase tracking-wide"*/}
            {/*  >*/}
            {/*    Book Layout*/}
            {/*  </label>*/}
            {/*  <div className="mt-3 grid grid-cols-3 gap-3">*/}
            {/*    <button*/}
            {/*      type="button"*/}
            {/*      onClick={() => setLayoutMode('standard')}*/}
            {/*      className={`flex flex-col items-center justify-center p-3 rounded-lg border-2 transition-all ${layoutMode === 'standard' ? 'border-app-iris bg-app-iris/5' : 'border-app-gray-200 hover:border-app-gray-300'}`}*/}
            {/*    >*/}
            {/*      <div className="w-full aspect-[4/3] bg-app-gray-200 rounded mb-2 border border-app-gray-300 shadow-sm" />*/}
            {/*      <span className="text-xs font-medium text-app-gray-900">Standard</span>*/}
            {/*      <span className="text-[10px] text-app-gray-500">Responsive</span>*/}
            {/*    </button>*/}

            {/*    /!*<button*!/*/}
            {/*    /!*  type="button"*!/*/}
            {/*    /!*  onClick={() => setLayoutMode('a4')}*!/*/}
            {/*    /!*  className={`flex flex-col items-center justify-center p-3 rounded-lg border-2 transition-all ${layoutMode === 'a4' ? 'border-app-iris bg-app-iris/5' : 'border-app-gray-200 hover:border-app-gray-300'}`}*!/*/}
            {/*    /!*>*!/*/}
            {/*    /!*  <div className="h-10 w-[min(100%,30px)] aspect-[210/297] bg-white rounded-sm mb-2 border border-app-gray-300 shadow-sm" />*!/*/}
            {/*    /!*  <span className="text-xs font-medium text-app-gray-900">A4 Print</span>*!/*/}
            {/*    /!*  <span className="text-[10px] text-app-gray-500">Fixed Page</span>*!/*/}
            {/*    /!*</button>*!/*/}

            {/*    /!*<button*!/*/}
            {/*    /!*  type="button"*!/*/}
            {/*    /!*  onClick={() => setLayoutMode('scrapbook')}*!/*/}
            {/*    /!*  className={`flex flex-col items-center justify-center p-3 rounded-lg border-2 transition-all ${layoutMode === 'scrapbook' ? 'border-app-iris bg-app-iris/5' : 'border-app-gray-200 hover:border-app-gray-300'}`}*!/*/}
            {/*    /!*>*!/*/}
            {/*    /!*  <div className="w-10 h-10 bg-white rounded-sm mb-2 border border-app-gray-300 shadow-sm" />*!/*/}
            {/*    /!*  <span className="text-xs font-medium text-app-gray-900">Scrapbook</span>*!/*/}
            {/*    /!*  <span className="text-[10px] text-app-gray-500">Square 1:1</span>*!/*/}
            {/*    /!*</button>*!/*/}
            {/*  </div>*/}
            {/*</div>*/}

            {creationType === 2 && (
              <PdfPanel
                source={pdfSource} onSourceChange={setPdfSource}
                file={pdfFile} onFileChange={handlePdfChange}
                url={pdfUrl} onUrlChange={setPdfUrl}
                nepali={pdfNepali} onNepaliChange={setPdfNepali}
                status={pdfStatus} disabled={loading}
              />
            )}
            {creationType === 0 && (
              <ChapterModePanel promptMode={promptMode} onPromptModeChange={setPromptMode} prompt={prompt} onPromptChange={setPrompt} />
            )}

            <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
              <Button type="button" variant="ghost" className="-ml-3 text-muted-foreground" onClick={() => navigate('/books')} disabled={loading}>Skip for now</Button>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" className="hidden text-muted-foreground sm:inline-flex" onClick={() => navigate(-1)} disabled={loading}>
                  <ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />
                  Back
                </Button>
                <Button type="submit" data-testid="create-book-submit" disabled={!title.trim() || loading}>
                  {loading ? 'Creating…' : 'Continue'}
                </Button>
              </div>
            </div>
          </form>
        }
        right={
          <>
            <BookCardPreview title={title} subtitle={subtitle} coverImage={coverImagePreview} />
            <SummaryCard
              title="What we'll set up"
              rows={[
                { label: 'Book title', value: title.trim() || 'Not set yet' },
                {
                  label: 'Mode',
                  value: creationType === 0
                    ? (promptMode ? 'AI-assisted (Custom)' : 'AI-assisted (Baby Journal)')
                    : creationType === 2 ? 'Imported from a PDF' : 'Start Blank'
                },
                { label: 'Est. chapters', value: creationType === 0 ? '8–12 (editable later)' : creationType === 2 ? 'From PDF bookmarks' : 'Add manually' },
              ]}
            />
          </>
        }
      />
    </PageContent>
  );
};

export default CreateBook;
