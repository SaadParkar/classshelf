import React, { useEffect, useState } from 'react';
import * as mammoth from 'mammoth/mammoth.browser';
import DOMPurify from 'dompurify';
import { Download, FileType, RefreshCw } from 'lucide-react';

interface DocxViewerProps {
  url: string;
  title: string;
  sizeLabel: string;
  downloading: boolean;
  onDownload: () => void;
}

const DocxViewer = React.memo(function DocxViewer({
  url,
  title,
  sizeLabel,
  downloading,
  onDownload,
}: DocxViewerProps) {
  const [safeHtml, setSafeHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFallbackReason(null);
    setSafeHtml(null);

    async function loadAndConvert() {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error('fetch');
        }
        const arrayBuffer = await res.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });

        const sanitized = DOMPurify.sanitize(result.value || '', {
          USE_PROFILES: { html: true },
          FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
        });

        // Verify meaningful readable content rendered
        const textCheck = sanitized.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
        const hasImagesOrTables = /<(img|table)\b/i.test(sanitized);

        if (!textCheck && !hasImagesOrTables) {
          if (!cancelled) {
            setFallbackReason(
              'This Word document uses complex layouts or drawings that display best when downloaded.'
            );
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setSafeHtml(sanitized);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setFallbackReason(
            'In-browser preview is unavailable for this document. Download the file to open it cleanly.'
          );
          setLoading(false);
        }
      }
    }

    void loadAndConvert();

    return () => {
      cancelled = true;
    };
  }, [url, reloadSeq]);

  if (loading) {
    return (
      <div className="p-8 space-y-4 bg-[#FFFDF8]">
        <div className="h-8 w-1/2 rounded bg-[#EFE7D5]" />
        <div className="h-96 rounded bg-[#F6F1E4]" />
      </div>
    );
  }

  if (fallbackReason || !safeHtml) {
    return (
      <div className="p-10 sm:p-16 text-center space-y-5 bg-[#FAF5E7]">
        <div className="w-16 h-16 rounded-2xl bg-[#EBF0FD] text-cobalt font-mono font-bold text-base flex items-center justify-center mx-auto border border-[#C5D2F5]">
          <FileType className="w-7 h-7" aria-hidden="true" />
        </div>
        <div className="space-y-2 max-w-md mx-auto">
          <h2 className="font-fraunces text-2xl font-semibold text-navy-ink">{title}</h2>
          <p className="text-base text-[#5A5243]">{fallbackReason}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={downloading}
            onClick={onDownload}
            className="min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center gap-2 transition-transform duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{downloading ? 'Preparing download...' : `Download DOCX (${sizeLabel})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setReloadSeq((n) => n + 1)}
            className="min-h-12 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry Preview</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#EFE7D5] p-4 sm:p-8">
      <div className="max-w-3xl mx-auto bg-[#FFFDF9] border border-[#D8CEB8] rounded-xl p-6 sm:p-10 shadow-sm">
        <div className="pb-4 mb-6 border-b border-dashed border-[#DFD5C0] flex items-center justify-between gap-4 text-xs text-[#6B5F4B]">
          <span className="font-mono font-semibold text-cobalt">DOCX Browser Reading View</span>
          <span>Download the original file if exact page breaks matter.</span>
        </div>

        <div
          className="text-[#1F2430] text-[15px] leading-relaxed space-y-3 [&_h1]:font-fraunces [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-navy-ink [&_h1]:mt-6 [&_h1]:mb-2 [&_h2]:font-fraunces [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-navy-ink [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:font-fraunces [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-navy-ink [&_h3]:mt-4 [&_h3]:mb-1.5 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1 [&_strong]:font-semibold [&_strong]:text-navy-ink [&_a]:text-cobalt [&_a]:underline [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_th]:border [&_th]:border-[#D8CEB8] [&_th]:bg-[#F5EFE0] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_td]:border [&_td]:border-[#DFD5C0] [&_td]:px-3 [&_td]:py-2 [&_td]:text-sm [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_img]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-[#C9A75F] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-[#5A5243]"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      </div>
    </div>
  );
});

export default DocxViewer;
