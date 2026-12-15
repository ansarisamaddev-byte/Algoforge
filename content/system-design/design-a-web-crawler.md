---

## title: "Design a Web Crawler" description: "Web crawler design for interviews: requirements, back-of-the-envelope estimation, high-level workflow, DFS vs BFS, URL Frontier (politeness, priority, freshness), HTML downloader optimizations, robustness, and spider traps." category: "System Design" slug: "design-a-web-crawler" date: "2026-12-15" readTime: "15 min read" featured: false

# Design a Web Crawler

A **web crawler** (also known as a **robot** or **spider**) is widely used by search engines to discover new or updated content on the web. Content can be a web page, image, video, PDF file, etc. A crawler starts by collecting a few seed web pages and recursively follows links on those pages to discover new content.

### Common use cases

* **Search engine indexing:** The most common use case. Collects web pages to build a local index for search engines (e.g., **Googlebot**).
* **Web archiving:** Preserves web information for future historical use (e.g., **US Library of Congress**, **EU Web Archive**).
* **Web mining:** Discovers useful knowledge from internet data (e.g., financial firms downloading shareholder meetings and annual reports).
* **Web monitoring:** Detects copyright and trademark infringements across the internet (e.g., **Digimarc**).

---

## Step 1: Understand the problem and establish design scope

The basic algorithm of a web crawler is simple:

1. Given a set of URLs, download all web pages addressed by those URLs.
2. Extract URLs from these web pages.
3. Add new URLs to the list of URLs to be downloaded, and repeat.

However, designing a massively scalable web crawler requires clarifying exact scope and requirements with the interviewer:

| Question | Interviewer's answer |
| --- | --- |
| What is the main purpose of the crawler? | **Search engine indexing** |
| How many web pages does the crawler collect per month? | **1 billion pages** |
| What content types are included? | **HTML only** |
| Shall we consider newly added or edited web pages? | **Yes** |
| Do we need to store HTML pages crawled from the web? | **Yes, up to 5 years** |
| How do we handle web pages with duplicate content? | **Pages with duplicate content should be ignored** |

### Characteristics of a good web crawler

* **Scalability:** The web contains billions of pages; crawling must be highly efficient using parallelization.
* **Robustness:** The web is full of traps—malformed HTML, unresponsive servers, crashes, and malicious links. The crawler must handle edge cases gracefully.
* **Politeness:** The crawler must not overwhelm a host website with too many requests in a short time interval.
* **Extensibility:** The architecture must be flexible enough to support new content types (such as images or PDFs) later without a major redesign.

### Back-of-the-envelope estimation

* **Monthly download volume:** $1\text{ billion}$ web pages per month.
* **Average QPS:**

  $$
  \frac{1,000,000,000}{30\text{ days} \times 24\text{ hours} \times 3600\text{ seconds}} \approx 400\text{ pages/sec}
  $$
* **Peak QPS:**

  $$
  2 \times \text{QPS} = 800\text{ pages/sec}
  $$
* **Monthly storage:** Assuming an average web page size of $500\text{ KB}$:

  $$
  1\text{ billion} \times 500\text{ KB} = 500\text{ TB/month}
  $$
* **5-year total storage:**

  $$
  500\text{ TB} \times 12\text{ months} \times 5\text{ years} = 30\text{ PB}
  $$

---

## Step 2: Propose high-level design and get buy-in

```mermaid
flowchart TB
    SEED(["Seed URLs"]) -->|"1"| UF[["URL Frontier"]]
    UF -->|"2"| HD["HTML Downloader"]
    DNS[("DNS Resolver")] <-->|"3"| HD
    HD -->|"4"| CP["Content Parser"]
    CP -->|"5"| CS{"Content Seen?"}
    CS -->|"6a. Yes"| DROP["Discard Content"]
    CS -->|"6b. No"| CSTOR[("Content Storage")]
    CS -->|"6b. No"| LE["URL / Link Extractor"]
    LE -->|"7"| UFILT["URL Filter"]
    UFILT -->|"8"| USEEN{"URL Seen?"}
    USEEN -->|"9a. Yes"| IGN["Ignore URL"]
    USEEN -->|"9b. No"| USTOR[("URL Storage")]
    USEEN -->|"10. Add new URL"| UF
```

### Core components

 1. **Seed URLs:** The starting point for the crawl process. To crawl the entire web, divide the URL space into smaller subspaces based on **locality** (country-specific popular sites) or **topics** (shopping, sports, healthcare, etc.).
 2. **URL Frontier:** Stores URLs waiting to be downloaded. At a high level, this acts as a First-In-First-Out (FIFO) queue splitting crawl state into *to be downloaded* and *already downloaded*.
 3. **HTML Downloader:** Fetches web pages from the internet using URLs provided by the URL Frontier.
 4. **DNS Resolver:** Translates domain names (e.g., `www.wikipedia.org`) into IP addresses (e.g., `198.35.26.96`) so the HTML Downloader can connect.
 5. **Content Parser:** Parses and validates downloaded HTML pages to filter out malformed pages that waste storage or cause errors. Separated from the downloader to avoid slowing down fetching.
 6. **Content Seen?:** Research shows roughly **29%** of web pages contain duplicate content. Instead of slow character-by-character comparison, this component compares **hash values** of HTML documents to detect duplicates.
 7. **Content Storage:** Persists HTML content using a hybrid of **disk** (for the massive 30 PB dataset) and **memory** (for popular content to reduce latency).
 8. **URL Extractor:** Parses HTML pages and extracts hyperlinks, converting relative paths (e.g., `/wiki/System`) into absolute URLs (`https://en.wikipedia.org/wiki/System`).
 9. **URL Filter:** Excludes unwanted content types, file extensions, error links, and URLs on blacklisted sites.
10. **URL Seen?:** Tracks URLs already visited or currently in the Frontier to prevent redundant crawling and infinite loops. Commonly implemented via **Bloom filters** and **hash tables**.
11. **URL Storage:** Persistent storage for already visited URLs.

### Step-by-step crawler workflow

 1. Add **Seed URLs** to the **URL Frontier**.
 2. **HTML Downloader** fetches a batch of URLs from the **URL Frontier**.
 3. **HTML Downloader** resolves IP addresses via the **DNS Resolver** and downloads the web pages.
 4. **Content Parser** parses and validates the HTML pages.
 5. Validated content is passed to **Content Seen?**.
 6. **Content Seen?** checks if the content hash already exists in storage:
    * **If yes:** The page is a duplicate and is discarded.
    * **If no:** Store the page in **Content Storage** and forward it to the **URL Extractor**.
 7. **URL Extractor** extracts links from the HTML page.
 8. Extracted links pass through the **URL Filter**.
 9. Filtered links are checked against **URL Seen?**.
10. If the URL has already been processed, ignore it.
11. If the URL is new, record it in **URL Storage** and enqueue it into the **URL Frontier**.

---

## Step 3: Design deep dive

### DFS vs BFS

The web can be modeled as a directed graph where pages are nodes and hyperlinks are edges:

* **Depth-First Search (DFS):** Usually a poor choice because crawl depth can become arbitrarily deep.
* **Breadth-First Search (BFS):** Commonly used via a FIFO queue, but standard BFS has two major flaws:
  1. **Impoliteness:** Most links on a page point back to the same host (internal links). Parallel workers dequeuing them simultaneously will flood a single server (e.g., Wikipedia) with requests.
  2. **No prioritization:** Standard BFS treats all pages equally, ignoring page quality, PageRank, traffic, or update frequency.

### URL Frontier

The **URL Frontier** solves both BFS flaws by splitting into **Front Queues** (managing priority) and **Back Queues** (managing politeness).

```mermaid
flowchart TB
    IN(["Incoming URLs"]) --> PR["Prioritizer"]
    subgraph FQ["Front Queues (Priority)"]
        F1["Queue f1 (High)"]
        F2["Queue f2 (Medium)"]
        FN["Queue fn (Low)"]
    end
    PR --> F1
    PR --> F2
    PR --> FN
    F1 --> QS1["Queue Selector (Biased Random)"]
    F2 --> QS1
    FN --> QS1
    QS1 --> QR["Queue Router + Host Mapping Table"]
    subgraph BQ["Back Queues (Politeness: 1 Host per Queue)"]
        B1["Queue b1 (wikipedia.org)"]
        B2["Queue b2 (apple.com)"]
        BN["Queue bn (github.com)"]
    end
    QR --> B1
    QR --> B2
    QR --> BN
    B1 --> QS2["Queue Selector"]
    B2 --> QS2
    BN --> QS2
    QS2 --> W1["Worker Thread 1"]
    QS2 --> W2["Worker Thread 2"]
    QS2 --> WN["Worker Thread N"]
```

#### 1. Priority (Front Queues)

* **Prioritizer:** Takes incoming URLs and computes priority scores based on usefulness (PageRank, website traffic, update frequency).
* **Queues $f_1 \dots f_n$:** Each queue corresponds to a priority tier.
* **Queue selector:** Randomly selects a front queue with a statistical bias toward higher-priority queues.

#### 2. Politeness (Back Queues)

* **Queue router & Mapping table:** Ensures each back queue ($b_1, b_2, \dots, b_n$) contains URLs from **only one host**.
* **Worker threads $1 \dots N$:** Each worker thread pulls from one assigned back queue and downloads pages **one at a time** from that host, adding a polite delay between consecutive downloads.

#### 3. Freshness

To keep the dataset up to date without recrawling everything indiscriminately:

* Recrawl based on a web page's historical update frequency.
* Prioritize important pages to be recrawled first and more often.

#### 4. Storage for URL Frontier

With hundreds of millions of URLs in the frontier, pure memory is neither durable nor scalable, while pure disk is too slow. We use a **hybrid storage approach**:

* Store the vast majority of URLs on **disk**.
* Maintain **in-memory buffers** for fast enqueue/dequeue operations, periodically flushing buffered data to disk.

---

### HTML Downloader optimizations

#### Robots Exclusion Protocol (`robots.txt`)

Before crawling any website, the crawler must inspect `robots.txt` to see which paths are disallowed. To avoid downloading `robots.txt` repeatedly, cache the parsed rules and refresh them periodically.

```text
# Example from https://www.amazon.com/robots.txt
User-agent: Googlebot
Disallow: /creatorhub/*
Disallow: /rss/people/*/reviews
Disallow: /gp/pdp/rss/*/reviews
Disallow: /gp/cdp/member-reviews/
Disallow: /gp/aw/cr/
```

#### Performance optimizations

1. **Distributed crawl:** Partition the URL space across multiple crawl servers, each running multiple worker threads.
2. **Cache DNS Resolver:** Synchronous DNS lookups take $10\text{ms}$ to $200\text{ms}$ and block threads. Maintain a local **DNS cache** updated periodically via cron jobs.
3. **Locality:** Place crawl servers, caches, queues, and storage geographically close to target website hosts to minimize network round-trip latency.
4. **Short timeout:** Enforce a strict maximum wait time so unresponsive or slow servers do not stall worker threads indefinitely.

---

### Robustness & Extensibility

#### Robustness

* **Consistent hashing:** Distributes URL loads evenly across downloaders and allows adding/removing downloader servers smoothly.
* **Save crawl states and data:** Persist crawl progress and states to storage so disrupted crawls can resume without starting over.
* **Exception handling:** Gracefully catch network timeouts, HTTP errors, and parser crashes without bringing down the worker node.
* **Data validation:** Validate URLs and parsed payloads before storage to prevent corrupted states.

#### Extensibility

Design the pipeline with pluggable modules so new content types or capabilities can be added with minimal friction:

```mermaid
flowchart LR
    HD["HTML Downloader"] --> CP["Content Parser"]
    HD -.->|"Pluggable"| PNG["PNG Downloader Module"]
    HD -.->|"Pluggable"| WM["Web Monitor Module"]
    CP --> CS[("Content Storage")]
    PNG --> CS
    WM --> CS
```

---

### Detect and avoid problematic content

| Problem | Description | Mitigation Strategy |
| --- | --- | --- |
| **Redundant content** | Nearly **30%** of web pages are exact or near duplicates. | Compute content hashes/checksums (`Content Seen?`) to discard duplicates before storage. |
| **Spider traps** | Web pages that trap crawlers in infinite loops (e.g., `example.com/foo/bar/foo/bar/...`). | Set a **maximal URL length**, monitor websites yielding abnormally high page counts, and apply custom URL filters or manual domain exclusions. |
| **Data noise** | Advertisements, boilerplate code snippets, and spam links with little value. | Use content-filtering heuristics and anti-spam classifiers to exclude noisy pages. |

---

## Step 4: Wrap up & additional talking points

If time permits at the end of the interview, consider discussing:

* **Server-side rendering (Dynamic rendering):** Many modern sites generate links dynamically via JavaScript/AJAX. Use headless browsers to render pages before extracting links.
* **Filter out unwanted pages:** Deploy an anti-spam component to preserve finite storage and crawl bandwidth for high-quality pages.
* **Database replication and sharding:** Improve availability, scalability, and reliability of URL and content storage layers.
* **Horizontal scaling:** Keep downloaders stateless so hundreds or thousands of servers can be added seamlessly.
* **Analytics:** Collect crawl metrics (success rates, domain latency, duplicate ratios) to continuously fine-tune frontier prioritization and politeness delays.

## Quick-reference terms

* **URL Frontier:** Two-stage queue system (Front Queues + Back Queues) managing URL prioritization and host politeness.
* **Front Queues:** Priority queues fed by a Prioritizer (using PageRank, traffic, update frequency).
* **Back Queues:** Host-isolated FIFO queues ensuring a worker thread hits only one host at a time with delays.
* **Robots Exclusion Protocol (`robots.txt`):** Standard file defining disallowed paths for web crawlers.
* **Bloom Filter:** Space-efficient probabilistic data structure used in `URL Seen?` to check if a URL has already been visited.
* **Spider Trap:** Infinite URL structure or dynamically generated loop designed or misconfigured to stall crawlers.
* **Dynamic / Server-Side Rendering:** Executing client-side JavaScript prior to link extraction to discover AJAX-rendered links.