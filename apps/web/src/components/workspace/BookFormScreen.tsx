import React, { useState } from 'react';
import { ArrowLeft, ImagePlus, Trash2 } from 'lucide-react';
import {
  ACADEMIC_CATEGORIES,
  COVER_PRESETS,
  GENERAL_CATEGORIES,
} from '../../data/mockData';
import {
  Book,
  BookAudience,
  BookInput,
  BookSaveResult,
  BookCondition,
  BookCoverConfig,
  BookFormat,
  BookVisibility,
  EducationLevel,
  StoreProfile,
} from '../../types/bookstore';
import { BookCover } from '../ui/BookCover';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS, PageHeader } from '../ui/Common';

interface BookFormScreenProps {
  store: StoreProfile;
  existingBook?: Book | null;
  onSave: (input: BookInput, mode: 'publish' | 'draft') => Promise<BookSaveResult>;
  onCancel: () => void;
  /** Editing an existing book never changes stock; that happens through inventory adjustments. */
  stockLocked?: boolean;
  /** Custom cover image uploads are only available once uploads are connected. */
  allowImageUpload?: boolean;
}

export const BookFormScreen: React.FC<BookFormScreenProps> = ({
  store,
  existingBook,
  onSave,
  onCancel,
  stockLocked = false,
  allowImageUpload = true,
}) => {
  const defaultAudience: BookAudience =
    existingBook?.audience ??
    (store.storeType === 'Academic/Educational' ? 'Academic' : 'General');

  const [audience, setAudience] = useState<BookAudience>(defaultAudience);
  const [title, setTitle] = useState(existingBook?.title ?? '');
  const [authors, setAuthors] = useState(existingBook?.authors ?? '');
  const [isbn, setIsbn] = useState(existingBook?.isbn ?? '');
  const [publisher, setPublisher] = useState(existingBook?.publisher ?? '');
  const [category, setCategory] = useState(
    existingBook?.category ??
      (defaultAudience === 'Academic'
        ? ACADEMIC_CATEGORIES[0]
        : GENERAL_CATEGORIES[0])
  );
  const [description, setDescription] = useState(existingBook?.description ?? '');
  const [priceNgn, setPriceNgn] = useState(
    existingBook ? String(existingBook.priceNgn) : ''
  );
  const [stock, setStock] = useState(
    existingBook ? String(existingBook.stock) : '10'
  );
  const [visibility, setVisibility] = useState<BookVisibility>(
    existingBook?.visibility ?? 'Published'
  );
  const [cover, setCover] = useState<BookCoverConfig>(
    existingBook?.cover ?? COVER_PRESETS[0].config
  );

  // Academic optional fields
  const [subjectOrCourse, setSubjectOrCourse] = useState(
    existingBook?.subjectOrCourse ?? ''
  );
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    existingBook?.educationLevel ?? 'Secondary'
  );
  const [classOrYear, setClassOrYear] = useState(existingBook?.classOrYear ?? '');
  const [curriculumRelevance, setCurriculumRelevance] = useState(
    existingBook?.curriculumRelevance ?? ''
  );
  const [edition, setEdition] = useState(existingBook?.edition ?? '');

  // General optional fields
  const [genre, setGenre] = useState(existingBook?.genre ?? '');
  const [format, setFormat] = useState<BookFormat>(
    existingBook?.format ?? 'Paperback'
  );
  const [condition, setCondition] = useState<BookCondition>(
    existingBook?.condition ?? 'New'
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const categoryOptions =
    audience === 'Academic' ? ACADEMIC_CATEGORIES : GENERAL_CATEGORIES;

  const handleAudienceSwitch = (next: BookAudience) => {
    setAudience(next);
    const nextList = next === 'Academic' ? ACADEMIC_CATEGORIES : GENERAL_CATEGORIES;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleCoverImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCover((prev) => ({ ...prev, customImageDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const validateAndSubmit = async (targetVisibility: BookVisibility) => {
    if (submitting) return;
    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = 'Enter the book title.';
    if (!authors.trim()) nextErrors.authors = 'Enter at least one author.';
    const parsedPrice = Number(priceNgn);
    if (!priceNgn || !Number.isInteger(parsedPrice) || parsedPrice <= 0) {
      nextErrors.priceNgn = 'Enter a whole-number price in Naira.';
    }
    const parsedStock = Number(stock);
    if (stock === '' || !Number.isInteger(parsedStock) || parsedStock < 0) {
      nextErrors.stock = 'Enter a whole-number quantity of 0 or more.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const input: BookInput = {
      title: title.trim(),
      authors: authors.trim(),
      isbn: isbn.trim() || undefined,
      sku: existingBook?.sku,
      publisher: publisher.trim() || undefined,
      category: category.trim() || categoryOptions[0],
      description: description.trim() || undefined,
      priceNgn: parsedPrice,
      stock: parsedStock,
      audience,
      visibility: targetVisibility,
      featured: existingBook?.featured ?? false,
      cover,
      ...(audience === 'Academic'
        ? {
            subjectOrCourse: subjectOrCourse.trim() || undefined,
            educationLevel,
            classOrYear: classOrYear.trim() || undefined,
            curriculumRelevance: curriculumRelevance.trim() || undefined,
            edition: edition.trim() || undefined,
          }
        : {
            genre: genre.trim() || undefined,
            format,
            condition,
          }),
    };

    setSubmitting(true);
    setFormError(null);
    const result = await onSave(input, targetVisibility === 'Published' ? 'publish' : 'draft');
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      setFormError(result.message);
      setSubmitting(false);
    }
    // On success the parent leaves this screen, so there is nothing to reset.
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to books</span>
        </button>
      </div>

      <PageHeader
        title={existingBook ? 'Edit book' : 'Add a new book'}
        description="Complete the basic details below. Optional fields adapt based on whether this is a general or academic title."
      />

      {formError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {formError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Form Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Section 1: Book Type */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                1. Book audience & type
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Choose how this book should be grouped in your catalogue.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleAudienceSwitch('General')}
                className={`rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                  audience === 'General'
                    ? 'border-[#14532D] bg-[#ECFDF5]'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <p className="text-sm font-semibold text-zinc-900">
                  General book
                </p>
                <p className="mt-0.5 text-xs text-zinc-600">
                  Fiction, non-fiction, business, religious, or children’s books.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleAudienceSwitch('Academic')}
                className={`rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                  audience === 'Academic'
                    ? 'border-[#14532D] bg-[#ECFDF5]'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <p className="text-sm font-semibold text-zinc-900">
                  Academic / Educational
                </p>
                <p className="mt-0.5 text-xs text-zinc-600">
                  School textbooks, WAEC/JAMB prep, university & professional texts.
                </p>
              </button>
            </div>
          </section>

          {/* Section 2: Required Common Fields */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              2. Core book details
            </h2>

            <FormField
              label="Book title"
              htmlFor="bk-title"
              required
              error={errors.title}
            >
              <input
                id="bk-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setErrors((p) => ({ ...p, title: '' }));
                }}
                className={INPUT_BASE_CLASS}
                placeholder="e.g. Essential Senior Secondary Physics"
              />
            </FormField>

            <FormField
              label="Author(s)"
              htmlFor="bk-authors"
              required
              error={errors.authors}
            >
              <input
                id="bk-authors"
                type="text"
                value={authors}
                onChange={(e) => {
                  setAuthors(e.target.value);
                  setErrors((p) => ({ ...p, authors: '' }));
                }}
                className={INPUT_BASE_CLASS}
                placeholder="e.g. Dr. Ngozi Eze & A. K. Lawal"
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Category" htmlFor="bk-category" required>
                <select
                  id="bk-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={INPUT_BASE_CLASS}
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Publisher" htmlFor="bk-publisher" optionalTag>
                <input
                  id="bk-publisher"
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. Savannah Ink Press"
                />
              </FormField>
            </div>

            <FormField label="ISBN" htmlFor="bk-isbn" optionalTag>
              <input
                id="bk-isbn"
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                className={`${INPUT_BASE_CLASS} font-mono`}
                placeholder="978-978-0000-00-0"
              />
            </FormField>

            <FormField label="Short description" htmlFor="bk-desc" optionalTag>
              <textarea
                id="bk-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_BASE_CLASS}
                placeholder="Brief summary to help customers know what this book covers..."
              />
            </FormField>
          </section>

          {/* Section 3: Conditional Academic or General Optional Fields */}
          {audience === 'Academic' ? (
            <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-900">
                  3. Academic details
                </h2>
                <span className="text-xs text-zinc-500">
                  Optional · helps students & parents filter
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Subject or course" htmlFor="bk-subject" optionalTag>
                  <input
                    id="bk-subject"
                    type="text"
                    value={subjectOrCourse}
                    onChange={(e) => setSubjectOrCourse(e.target.value)}
                    className={INPUT_BASE_CLASS}
                    placeholder="e.g. Mathematics, Commercial Law"
                  />
                </FormField>

                <FormField label="Education level" htmlFor="bk-level" optionalTag>
                  <select
                    id="bk-level"
                    value={educationLevel}
                    onChange={(e) =>
                      setEducationLevel(e.target.value as EducationLevel)
                    }
                    className={INPUT_BASE_CLASS}
                  >
                    {(
                      [
                        'Primary',
                        'Secondary',
                        'Undergraduate',
                        'Postgraduate',
                        'Professional',
                        'Other',
                      ] as EducationLevel[]
                    ).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Class / year / level" htmlFor="bk-class" optionalTag>
                  <input
                    id="bk-class"
                    type="text"
                    value={classOrYear}
                    onChange={(e) => setClassOrYear(e.target.value)}
                    className={INPUT_BASE_CLASS}
                    placeholder="e.g. SS2, 300 Level, Primary 5"
                  />
                </FormField>

                <FormField
                  label="Curriculum / exam relevance"
                  htmlFor="bk-curriculum"
                  optionalTag
                >
                  <input
                    id="bk-curriculum"
                    type="text"
                    value={curriculumRelevance}
                    onChange={(e) => setCurriculumRelevance(e.target.value)}
                    className={INPUT_BASE_CLASS}
                    placeholder="e.g. WAEC, NECO, JAMB, NERDC"
                  />
                </FormField>
              </div>

              <FormField label="Edition" htmlFor="bk-edition" optionalTag>
                <input
                  id="bk-edition"
                  type="text"
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. 4th Revised Edition"
                />
              </FormField>
            </section>
          ) : (
            <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-900">
                  3. General book details
                </h2>
                <span className="text-xs text-zinc-500">Optional</span>
              </div>

              <FormField label="Genre / topic" htmlFor="bk-genre" optionalTag>
                <input
                  id="bk-genre"
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. Literary Fiction, Business, Devotional"
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Format" htmlFor="bk-format" optionalTag>
                  <select
                    id="bk-format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as BookFormat)}
                    className={INPUT_BASE_CLASS}
                  >
                    {(['Paperback', 'Hardcover', 'E-book', 'Other'] as BookFormat[]).map(
                      (fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt}
                        </option>
                      )
                    )}
                  </select>
                </FormField>

                <FormField label="Condition" htmlFor="bk-condition" optionalTag>
                  <select
                    id="bk-condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as BookCondition)}
                    className={INPUT_BASE_CLASS}
                  >
                    <option value="New">New</option>
                    <option value="Used">Used</option>
                  </select>
                </FormField>
              </div>
            </section>
          )}

          {/* Section 4: Pricing & Stock */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              4. Pricing & stock
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                label="Price (NGN)"
                htmlFor="bk-price"
                required
                error={errors.priceNgn}
              >
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-zinc-500">
                    ₦
                  </span>
                  <input
                    id="bk-price"
                    type="number"
                    min="0"
                    step="1"
                    value={priceNgn}
                    onChange={(e) => {
                      setPriceNgn(e.target.value);
                      setErrors((p) => ({ ...p, priceNgn: '' }));
                    }}
                    className={`${INPUT_BASE_CLASS} pl-7 font-mono tabular-nums`}
                    placeholder="6500"
                  />
                </div>
              </FormField>

              <FormField
                label="Quantity in stock"
                htmlFor="bk-stock"
                required
                error={errors.stock}
                {...(stockLocked
                  ? { helperText: 'Change stock from Inventory so every change is recorded.' }
                  : {})}
              >
                <input
                  id="bk-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={stock}
                  disabled={stockLocked}
                  onChange={(e) => {
                    setStock(e.target.value);
                    setErrors((p) => ({ ...p, stock: '' }));
                  }}
                  className={`${INPUT_BASE_CLASS} font-mono tabular-nums`}
                />
              </FormField>

              <FormField label="Visibility" htmlFor="bk-visibility">
                <select
                  id="bk-visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as BookVisibility)}
                  className={INPUT_BASE_CLASS}
                >
                  <option value="Published">Published</option>
                  <option value="Draft">Draft</option>
                </select>
              </FormField>
            </div>
          </section>
        </div>

        {/* Cover Preview & Save Actions Column */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-lg border border-zinc-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-zinc-900">
              Book cover preview
            </h2>

            <div className="flex justify-center rounded-md border border-zinc-100 bg-[#F8F7F4] py-6">
              <div className="w-44">
                <BookCover
                  title={title || 'Untitled Book'}
                  authors={authors || 'Author Name'}
                  category={category}
                  cover={cover}
                  size="md"
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-zinc-700">
                Choose a cover palette
              </p>
              <div className="grid grid-cols-4 gap-2">
                {COVER_PRESETS.map((preset) => {
                  const isSelected =
                    !cover.customImageDataUrl && cover.bg === preset.config.bg;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      title={preset.label}
                      aria-label={`Use ${preset.label} cover`}
                      onClick={() =>
                        setCover({ ...preset.config, customImageDataUrl: undefined })
                      }
                      style={{ backgroundColor: preset.config.bg }}
                      className={`h-8 rounded border transition-transform cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-zinc-900 ring-offset-1 scale-95 border-white'
                          : 'border-black/15 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="border-t border-zinc-100 pt-3 flex items-center justify-between gap-2">
              {!allowImageUpload && (
                <p className="text-xs text-zinc-500">
                  Cover image uploads are coming soon. Pick a colour preset for now.
                </p>
              )}
              <label
                className={`inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 ${
                  allowImageUpload ? '' : 'hidden'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload cover image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverImageUpload}
                  className="sr-only"
                />
              </label>

              {cover.customImageDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setCover((prev) => ({ ...prev, customImageDataUrl: undefined }))
                  }
                  className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-5 space-y-3">
            <Button
              variant="primary"
              accentTheme={store.accentTheme}
              className="w-full"
              onClick={() => void validateAndSubmit(visibility)}
              disabled={submitting}
            >
              {existingBook ? 'Save changes' : 'Save book'}
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => void validateAndSubmit('Draft')}
              disabled={submitting}
            >
              Save as draft
            </Button>
            <Button variant="ghost" className="w-full" onClick={onCancel}>
              Cancel
            </Button>
          </section>
        </div>
      </div>
    </div>
  );
};
