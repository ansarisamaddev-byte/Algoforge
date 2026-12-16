---

## title: "Design a URL Shortener" description: "URL shortener design for interviews: requirements, back-of-the-envelope estimation, API design, 301 vs 302 redirects, hashing vs base 62 conversion, data model, and caching." category: "System Design" slug: "design-a-url-shortener" date: "2026-12-15" readTime: "10 min read" featured: false

# Design a URL Shortener

In this chapter, we tackle a classic system design interview question: designing a URL shortening service like **TinyURL**.

## Step 1: Understand the problem and establish design scope

System design interview questions are intentionally left open-ended. Asking clarification questions is critical to establishing the exact scope before diving into architecture.

| Question | Interviewer's answer |
| --- | --- |
| Can you give an example of how a URL shortener works? | Given `https://www.systeminterview.com/q=chatsystem&c=loggedin&v=v3&l=long`, the service creates an alias: `https://tinyurl.com/y7keocwj`. Clicking the alias redirects to the original URL. |
| What is the traffic volume? | **100 million** URLs are generated per day. |
| How long is the shortened URL? | **As short as possible.** |
| What characters are allowed in the shortened URL? | Combination of numbers (`0-9`) and characters (`a-z`, `A-Z`). |
| Can shortened URLs be deleted or updated? | For simplicity, assume shortened URLs **cannot be deleted or updated**. |

### Basic use cases

1. **URL shortening:** given a long URL $\rightarrow$ return a much shorter URL.
2. **URL redirecting:** given a shorter URL $\rightarrow$ redirect to the original URL.
3. **Non-functional requirements:** high availability, scalability, and fault tolerance.

### Back-of-the-envelope estimation

Walking through assumptions and calculations with the interviewer ensures both of you are on the same page:

* **Write operation:** $100\text{ million}$ URLs generated per day.
* **Write operation per second (QPS):**

  $$
  \frac{100,000,000}{24 \times 3600} \approx 1,160\text{ writes/sec}
  $$
* **Read operation per second:** Assuming a $10:1$ read-to-write ratio:

  $$
  1,160 \times 10 = 11,600\text{ reads/sec}
  $$
* **Total records over 10 years:** Assuming the service runs for $10$ years:

  $$
  100\text{ million} \times 365 \times 10 = 365\text{ billion records}
  $$
* **Storage requirement over 10 years:** Assuming an average URL length of $100\text{ bytes}$:

  $$
  365\text{ billion} \times 100\text{ bytes} = 36.5\text{ TB}
  $$

  *(Note: In the original text calculation $365\text{ billion} \times 100\text{ bytes} \times 10 = 365\text{ TB}$ is often cited as an upper bound buffer, though $365 \times 10^9 \times 100\text{ B} = 36.5\text{ TB}$ strictly).*

---

## Step 2: Propose high-level design and get buy-in

### API Endpoints

We design the APIs using a **REST-style** architecture. A URL shortener primarily needs two endpoints:

#### 1. URL shortening

To create a new short URL, a client sends a `POST` request containing the original long URL:

```http
POST /api/v1/data/shorten
```

* **Request parameter:** `{ "longUrl": "longURLString" }`
* **Response:** `shortURL`

#### 2. URL redirecting

To redirect a short URL to its corresponding long URL, a client sends a `GET` request:

```http
GET /api/v1/shortUrl
```

* **Response:** `longURL` returned in the `Location` header for HTTP redirection.

### URL redirecting

When a user enters a tiny URL into the browser, the server translates the short URL to the long URL via an HTTP redirect.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as URL Shortener Server
    participant L as Long URL Server
    C->>S: GET https://tinyurl.com/y7keocwj
    S-->>C: HTTP 301 or 302 Redirect
    C->>L: GET https://www.systeminterview.com/...
    L-->>C: Returns webpage content
```

#### 301 redirect vs 302 redirect

| Feature | 301 Redirect (Permanent) | 302 Redirect (Temporary) |
| --- | --- | --- |
| **Meaning** | The requested URL is **permanently** moved to the long URL. | The requested URL is **temporarily** moved to the long URL. |
| **Browser behavior** | Browser **caches** the response. Subsequent requests bypass the URL shortening service and go directly to the long URL server. | Browser **does not cache** the redirect. Every subsequent request hits the URL shortening service first. |
| **Best when...** | Priority is **reducing server load**, as only the first click hits your servers. | **Analytics** are important, as you can accurately track click rates and traffic sources. |

**Intuitive implementation:** Using an in-memory hash table storing `<shortURL, longURL>` pairs:

1. `longURL = hashTable.get(shortURL)`
2. Perform HTTP redirect to `longURL`.

### URL shortening

Assume the short URL format is `www.tinyurl.com/{hashValue}`. We need a hash function $f(x)$ that maps a `longURL` to a `hashValue`:

```mermaid
flowchart LR
    L["longURL: systeminterview.com/..."] --> F["Hash Function f(x)"]
    F --> S["shortURL: tinyurl.com/y7keocwj"]
```

**Hash function requirements:**

* Each `longURL` must be hashed to one `hashValue`.
* Each `hashValue` can be mapped back to the `longURL`.

---

## Step 3: Design deep dive

### Data model

Storing everything in an in-memory hash table is not feasible for real-world systems because memory is limited and expensive. Instead, we store the `<shortURL, longURL>` mapping in a **relational database**.

| Column | Type | Description |
| --- | --- | --- |
| `id` | `BIGINT` (PK) | Auto-incremented or distributed unique ID |
| `shortURL` | `VARCHAR(10)` (Indexed) | The shortened URL key (e.g., `zn9edcu`) |
| `longURL` | `VARCHAR(2048)` | The original long URL |

### Hash function & hash value length

The `hashValue` consists of characters from `[0-9, a-z, A-Z]`, giving $10 + 26 + 26 = 62$ possible characters. To find the minimum length $n$, we solve for the smallest $n$ such that $62^n \ge 365\text{ billion}$:

| $n$ (Length) | Maximal number of URLs ($62^n$) | Sufficient for 365 billion? |
| --- | --- | --- |
| 1 | $62^1 = 62$ | No |
| 2 | $62^2 = 3,844$ | No |
| 3 | $62^3 = 238,328$ | No |
| 4 | $62^4 = 14,776,336$ | No |
| 5 | $62^5 = 916,132,832$ | No |
| 6 | $62^6 = 56,800,235,584$ ($\approx 56.8\text{ billion}$) | No |
| **7** | **$62^7 = 3,521,614,606,208$ ($\approx 3.5\text{ trillion}$)** | **Yes** |
| 8 | $62^8 = 218,340,105,584,896$ ($\approx 218\text{ trillion}$) | Yes |

When $n = 7$, $62^7 \approx 3.5\text{ trillion}$, which is more than enough to hold $365\text{ billion}$ URLs. Thus, the length of `hashValue` is **7**.

We explore two main approaches for generating this 7-character string:

#### Approach 1: Hash + collision resolution

Use a well-known cryptographic or checksum hash function (CRC32, MD5, or SHA-1) on the `longURL`:

| Hash Function | Hash Value for `https://en.wikipedia.org/wiki/Systems_design` |
| --- | --- |
| **CRC32** | `5cb54054` (8 chars) |
| **MD5** | `5a62509a84df9ee03fe1230b9df8b84e` (32 chars) |
| **SHA-1** | `0eeae7916c06853901d9ccbefbfcaf4de57ed85b` (40 chars) |

Even CRC32 exceeds 7 characters. To make it fit:

1. Take the **first 7 characters** of the hash value.
2. Because truncation causes **hash collisions**, check if the `shortURL` already exists in the database.
3. If a collision occurs, **recursively append a predefined string** to the `longURL` and re-hash until a unique `shortURL` is found.

```mermaid
flowchart TD
    IN(["longURL"]) --> H["Compute Hash and take first 7 chars"]
    H --> DB{"Exists in DB or Bloom Filter?"}
    DB -->|"Yes (Collision)"| PAD["Append predefined string to longURL"]
    PAD --> H
    DB -->|"No"| SAVE["Save shortURL and longURL to DB"]
    SAVE --> OUT(["Return shortURL"])
```

* **Performance optimization:** Querying the database on every request to check for collisions is expensive. A **Bloom filter**—a space-efficient probabilistic data structure used to test whether an element is a member of a set—can quickly check if a `shortURL` is likely already taken before hitting the database.

#### Approach 2: Base 62 conversion

Base conversion translates a unique base-10 integer ID into a base-62 string representation using the 62 allowed characters:

* `0-9` $\rightarrow$ `0-9`
* `10-35` $\rightarrow$ `a-z`
* `36-61` $\rightarrow$ `A-Z`

**Conversion Example:** Convert $11157_{10}$ to base 62:

* $11157 = 2 \times 62^2 + 55 \times 62^1 + 59 \times 62^0 = [2, 55, 59]$
* Mapping digits: $2 \rightarrow \text{'2'}$, $55 \rightarrow \text{'T'}$, $59 \rightarrow \text{'X'}$
* Result: `2TX` $\rightarrow$ `https://tinyurl.com/2TX`

```python
CHARS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def to_base62(num: int) -> str:
    if num == 0:
        return CHARS[0]
    res = []
    while num > 0:
        res.append(CHARS[num % 62])
        num //= 62
    return "".join(reversed(res))

# Example: to_base62(11157) -> "2TX"
# Example: to_base62(2009215674938) -> "zn9edcu"
```

#### Comparison of the two approaches

| Hash + Collision Resolution | Base 62 Conversion |
| --- | --- |
| **Fixed** short URL length (7 chars). | Short URL length **is not fixed**; it goes up with the ID. |
| Does **not** need a unique ID generator. | **Depends on** a unique ID generator. |
| Collision is **possible** and has to be resolved. | Collision is **not possible** because ID is unique. |
| It's **not possible** to figure out the next available short URL because it doesn't depend on ID. | Easy to figure out what the next available short URL will be if ID increments by 1 for a new entry (**security concern**). |

---

### URL shortening deep dive

Using **Base 62 conversion**, the end-to-end shortening flow works as follows:

```mermaid
flowchart TD
    IN(["1. Input: longURL"]) --> CHECK{"2. Is longURL in DB?"}
    CHECK -->|"Yes"| FETCH["3. Fetch existing shortURL from DB"]
    FETCH --> RET(["Return shortURL"])
    CHECK -->|"No"| GEN["4. Generate new unique ID"]
    GEN --> CONV["5. Convert ID to shortURL via Base 62"]
    CONV --> INS["6. Save ID, shortURL, and longURL in DB"]
    INS --> RET
```

**Concrete example:**

1. Input `longURL`: `https://en.wikipedia.org/wiki/Systems_design`
2. Distributed unique ID generator returns ID: `2009215674938`
3. Base 62 conversion turns `2009215674938` into `zn9edcu`
4. Store the record in the database:

| `id` | `shortURL` | `longURL` |
| --- | --- | --- |
| `2009215674938` | `zn9edcu` | `https://en.wikipedia.org/wiki/Systems_design` |

> **Note on Unique ID Generation:** In a distributed environment, generating globally unique IDs without bottlenecks is non-trivial. Refer to **Chapter 7: Design A Unique ID Generator in Distributed Systems** (e.g., Twitter Snowflake, database ticket servers, or UUIDs) for implementation strategies.

---

### URL redirecting deep dive

Because reads outnumber writes ($10:1$), storing `<shortURL, longURL>` pairs in an in-memory **cache** (such as Redis or Memcached) dramatically improves read latency.

```mermaid
flowchart LR
    U(["User"]) -->|"1. GET /zn9edcu"| LB["2. Load Balancer"]
    LB --> WS["Web Servers"]
    WS <-->|"3. Cache lookup"| C[("Cache")]
    WS <-->|"4. Cache miss: query DB"| DB[("Database")]
    WS -.->|"5. HTTP 301 or 302 Redirect"| U
```

**Step-by-step redirecting flow:**

1. A user clicks a short URL link: `https://tinyurl.com/zn9edcu`.
2. The **load balancer** forwards the request to the **web servers**.
3. **Cache hit:** If `shortURL` is in the cache, return the `longURL` directly to the user.
4. **Cache miss:** Query the database for `shortURL`. If it exists, populate the cache and return `longURL`. If it does not exist in the database, return an error (e.g., `HTTP 404 Not Found`), as the user likely entered an invalid URL.
5. The `longURL` is returned to the user via an HTTP redirect (`301` or `302`).

---

## Step 4: Wrap up & additional talking points

If time permits at the end of the interview, consider discussing:

* **Rate limiter:** Protect the service from malicious users or bots flooding the API with URL creation requests (e.g., filtering by IP address or user ID).
* **Web server scaling:** Since the web tier is stateless, web servers can be scaled horizontally with ease.
* **Database scaling:** Database replication and sharding (e.g., sharding by `shortURL` hash or ID range) to handle $365\text{ billion}$ records.
* **Analytics:** Integrating click-stream analytics (country, timestamp, referrer) if using `302` redirects.
* **Availability, consistency, and reliability:** Concepts covered in foundational chapters (multi-region deployments, cache eviction policies like LRU).

## Quick-reference terms

* **301 Redirect:** Permanent redirect; cached by the browser, lowering server load.
* **302 Redirect:** Temporary redirect; always hits the shortener server first, enabling click analytics.
* **Base 62:** Encoding scheme using `[0-9, a-z, A-Z]` ($62$ characters) to represent large integers compactly.
* **Bloom Filter:** Space-efficient probabilistic data structure used to test set membership and avoid unnecessary DB lookups during hash collisions.
* **Distributed Unique ID Generator:** Service (such as Snowflake) that produces globally unique numeric IDs across distributed nodes.