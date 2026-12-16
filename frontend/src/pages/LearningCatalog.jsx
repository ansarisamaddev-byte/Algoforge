import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ArticleGrid from '../components/ArticleGrid';
import SectionHeader from '../components/SectionHeader';
import TrackCard from '../components/TrackCard';
import { siteConfig } from '../data/siteConfig';
import { getArticles } from '../lib/api';
import { useAsync, usePageTitle } from '../lib/hooks';
import NotFound from './NotFound';

export default function LearningCatalog({ type }) {
  const { language: languageId, topic: topicId } = useParams();
  const isLanguages = type === 'languages';
  const { data: articles, error, loading } = useAsync(getArticles, []);
  const language = isLanguages
    ? siteConfig.learningCatalog.languages.find((item) => item.id === languageId)
    : null;
  const topics = isLanguages
    ? language?.topics
    : siteConfig.learningCatalog.dsaTopics;
  const topic = topicId ? topics?.find((item) => item.id === topicId) : null;

  const title = topic?.title
    ?? (language ? `${language.title} Topics` : isLanguages ? 'Languages' : 'DSA Topics');
  usePageTitle(`${title} — AlgoForge`);

  if ((isLanguages && languageId && !language) || (topicId && !topic)) {
    return <NotFound message="That learning path does not exist (yet)." />;
  }

  const catalogItems = isLanguages && !language ? siteConfig.learningCatalog.languages : topics;
  const basePath = isLanguages ? (language ? `/languages/${language.id}` : '/languages') : '/dsa';

  if (!topic) {
    return (
      <div className="py-16 px-4 lg:px-8 max-w-7xl mx-auto w-full">
        <SectionHeader as="h1" kicker={isLanguages ? '// LANGUAGE_PATHS' : '// DSA_TOPICS'} title={title}>
          <p className="text-xs font-mono text-fg-2 max-w-sm">
            {language?.description ?? (isLanguages
              ? 'Choose a language to explore its topics and articles.'
              : 'Choose a topic to browse its questions and solutions.')}
          </p>
        </SectionHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {catalogItems.map((item, index) => {
            const count = isLanguages && !language
              ? item.topics.reduce((total, entry) => total + entry.articleSlugs.length, 0)
              : item.articleSlugs.length;
            const card = {
              ...item,
              track: isLanguages && !language ? `LANGUAGE_${String(index + 1).padStart(2, '0')}` : 'TOPIC',
              icon: item.icon ?? 'terminal',
              path: isLanguages && !language
                ? `/languages/${item.id}`
                : `${basePath}/${item.id}`,
            };
            return (
              <TrackCard
                key={item.id}
                category={card}
                count={count}
                countLabel={isLanguages ? 'ARTICLE' : 'QUESTION'}
              />
            );
          })}
        </div>
      </div>
    );
  }

  const articleSlugs = new Set(topic.articleSlugs);
  const topicArticles = (articles ?? []).filter((article) => articleSlugs.has(article.slug));
  const backPath = language ? `/languages/${language.id}` : '/dsa';
  const backLabel = language ? `${language.title} topics` : 'DSA topics';

  return (
    <div className="py-16 px-4 lg:px-8 max-w-7xl mx-auto w-full">
      <Link to={backPath} className="inline-flex items-center gap-2 font-mono text-xs text-fg-3 hover:text-forge mb-8">
        <ArrowLeft size={14} aria-hidden="true" /> {backLabel}
      </Link>
      <SectionHeader as="h1" kicker={language ? `// ${language.title.toUpperCase()}` : '// DSA_QUESTIONS'} title={topic.title}>
        <p className="text-xs font-mono text-fg-2 max-w-sm">
          {topic.description ?? (language ? `Articles about ${topic.title} in ${language.title}.` : `Questions and solutions about ${topic.title}.`)}
        </p>
      </SectionHeader>
      <ArticleGrid
        articles={topicArticles}
        loading={loading}
        error={error}
        emptyText={isLanguages ? 'NO_ARTICLES_YET — ADD_ARTICLE_SLUGS_TO_SITE_CONFIG' : 'NO_QUESTIONS_YET — ADD_ARTICLE_SLUGS_TO_SITE_CONFIG'}
      />
    </div>
  );
}
