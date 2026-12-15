---

## title: "Design a News Feed System" description: "News feed system design for interviews: requirements, feed publishing vs retrieval flows, fanout-on-write vs fanout-on-read (hybrid model), hotkey mitigation, hydration, and 5-layer cache architecture." category: "System Design" slug: "design-a-news-feed-system" date: "2026-12-15" readTime: "13 min read" featured: false

# Design a News Feed System

A **news feed** is the constantly updating list of stories in the middle of a user's home page—including status updates, photos, videos, links, app activity, and likes from people, pages, and groups that a user follows. This is a classic system design interview question, closely related to designing the **Facebook News Feed**, **Instagram Feed**, or **Twitter Timeline**.

---

## Step 1: Understand the problem and establish design scope

Clarifying requirements with the interviewer narrows down features, scale, and ranking complexity before jumping into architecture:

| Question | Interviewer's answer |
| --- | --- |
| Is this a mobile app, web app, or both? | **Both** |
| What are the important features? | A user can **publish a post** and **see friends' posts** on the news feed page |
| How is the news feed sorted? | **Reverse chronological order** (to keep things simple) |
| How many friends can a user have? | Up to **5,000 friends** |
| What is the traffic volume? | **10 million DAU** (Daily Active Users) |
| Can the feed contain images and videos, or just text? | It can contain **media files, including both images and videos** |

---

## Step 2: Propose high-level design and get buy-in

The high-level architecture is divided into two distinct flows:

1. **Feed publishing:** When a user publishes a post, corresponding data is written into the cache and database, and the post is populated into friends' news feeds.
2. **Newsfeed building:** Aggregating friends' posts in reverse chronological order to construct a user's news feed.

### Newsfeed APIs

Clients communicate with servers via HTTP-based REST APIs:

#### 1. Feed publishing API

To publish a new post, the client sends an HTTP `POST` request:

```http
POST /v1/me/feed
```

* **Params:**
  * `content`: Text of the post.
  * `auth_token`: Token used to authenticate API requests.

#### 2. Newsfeed retrieval API

To fetch the news feed, the client sends an HTTP `GET` request:

```http
GET /v1/me/feed
```

* **Params:**
  * `auth_token`: Token used to authenticate API requests.

---

### Feed publishing (High-Level)

```mermaid
flowchart TB
    U(["User"]) -->|"POST /v1/me/feed?content=Hello"| LB["Load Balancer"]
    LB --> WS["Web Servers"]
    WS --> PS["Post Service"]
    WS --> FS["Fanout Service"]
    WS --> NS["Notification Service"]
    PS --> PC[("Post Cache")]
    PS --> PDB[("Post DB")]
    FS --> NFC[("News Feed Cache")]
    NS -.->|"Push Notifications"| FR(["Friends"])
```

* **User:** Publishes a post via browser or mobile app (`POST /v1/me/feed?content=Hello&auth_token={auth_token}`).
* **Load Balancer:** Distributes incoming traffic across web servers.
* **Web Servers:** Route requests to internal microservices.
* **Post Service:** Persists the post in the **Post Database** and **Post Cache**.
* **Fanout Service:** Pushes new content to friends' news feeds in the **News Feed Cache** for fast retrieval.
* **Notification Service:** Informs friends that new content is available via push notifications.

---

### Newsfeed building (High-Level)

```mermaid
flowchart LR
    U(["User"]) -->|"GET /v1/me/feed"| LB["Load Balancer"]
    LB --> WS["Web Servers"]
    WS --> NFS["News Feed Service"]
    NFS <--> NFC[("News Feed Cache")]
```

* **User:** Sends a `GET /v1/me/feed` request to load the home feed.
* **Load Balancer:** Redirects traffic to web servers.
* **Web Servers:** Route requests to the **News Feed Service**.
* **News Feed Service:** Fetches pre-populated news feed IDs from the **News Feed Cache**.
* **News Feed Cache:** Stores the list of post IDs needed to render a user's news feed.

---

## Step 3: Design deep dive

### Feed publishing deep dive

```mermaid
flowchart TB
    U(["User"]) --> LB["Load Balancer"]
    LB --> WS["Web Servers (Auth + Rate Limiting)"]
    WS --> PS["Post Service"]
    WS --> FS["Fanout Service"]
    WS --> NS["Notification Service"]
    PS --> PC[("Post Cache")]
    PS --> PDB[("Post DB")]
    FS <--> GDB[("Graph DB")]
    FS <--> UC[("User Cache")]
    FS --> MQ[["Message Queue"]]
    MQ --> FW["Fanout Workers"]
    FW --> NFC[("News Feed Cache")]
```

#### Web servers

In addition to routing client traffic, web servers enforce:

* **Authentication:** Verifying `auth_token` so only signed-in users can publish posts.
* **Rate limiting:** Capping the number of posts a user can publish within a time window to prevent spam and abusive behavior.

#### Fanout service: Push vs Pull vs Hybrid

**Fanout** is the process of delivering a newly published post to all of a user's friends. There are two core models:

| Model | How it works | Pros | Cons |
| --- | --- | --- | --- |
| **Fanout on Write (Push)** | News feed is pre-computed at write time; the post is pushed immediately to friends' caches. | • Real-time feed generation.<br>• Very fast feed reads since feeds are pre-computed. | • **Hotkey problem:** Users with millions of followers cause massive write amplification.<br>• Wastes compute resources on inactive users who rarely log in. |
| **Fanout on Read (Pull)** | News feed is generated on-demand at read time when a user loads their home page. | • No wasted compute for inactive users.<br>• Eliminates the hotkey problem during writes. | • **Slow feed reads** since posts must be queried and aggregated on the fly. |

**Our Choice — The Hybrid Approach:**

1. Use **Fanout on Write (Push)** for the majority of regular users so feed reads remain fast and real-time.
2. Use **Fanout on Read (Pull)** for **celebrities or users with huge follower counts**—followers pull celebrity posts on demand to prevent system overload.
3. Apply **Consistent Hashing** to distribute requests and data evenly across servers and mitigate hotkey bottlenecks.

#### Step-by-step fanout service workflow

1. **Fetch friend IDs** from the **Graph Database** (graph DBs excel at managing friend relationships and recommendations).
2. **Fetch friend metadata** from the **User Cache** and filter out friends based on user privacy/mute settings (e.g., muted users or selective post-sharing lists).
3. **Enqueue the fanout job** by sending the filtered friend ID list and `post_id` to a **Message Queue**.
4. **Fanout Workers** consume messages from the queue and write `<post_id, user_id>` mappings into the **News Feed Cache**.
5. **Memory optimization:** Only IDs (`post_id`, `user_id`)—not full post or user objects—are stored in the News Feed Cache. A configurable list size limit is enforced per user because users rarely scroll through thousands of older posts, keeping memory usage compact and cache miss rates low.

**Example News Feed Cache layout (`<post_id, user_id>`):**

| `user_id` | Stored `post_id` list (Reverse Chronological) |
| --- | --- |
| `user_101` | `[post_905, post_882, post_841, ...]` |
| `user_102` | `[post_905, post_899, post_750, ...]` |

---

### Newsfeed retrieval deep dive

```mermaid
flowchart TB
    U(["User"]) -->|"1. GET /v1/me/feed"| LB["2. Load Balancer"]
    LB --> WS["3. Web Servers"]
    WS --> NFS["News Feed Service"]
    NFS <-->|"4. Fetch post IDs"| NFC[("News Feed Cache")]
    NFS <-->|"5a. Hydrate user info"| UC[("User Cache")]
    NFS <-->|"5b. Hydrate post content"| PC[("Post Cache")]
    NFS -.->|"6. Return hydrated JSON"| U
    CDN["CDN (Images & Videos)"] -.->|"Media assets"| U
```

**Step-by-step retrieval & hydration flow:**

1. A user sends a request to `GET /v1/me/feed`.
2. The **Load Balancer** forwards the request to **Web Servers**.
3. Web servers invoke the **News Feed Service**.
4. The News Feed Service fetches the list of `post_id`s from the **News Feed Cache**.
5. **Hydration:** A feed requires more than raw IDs—it needs usernames, profile pictures, post text, and media URLs. The News Feed Service queries the **User Cache** and **Post Cache** to hydrate full user and post objects.
6. The fully hydrated news feed is returned as **JSON** to the client, while heavy media assets (images and videos) are served directly from a **CDN** for low latency.

---

### 5-Layer cache architecture

Caching is the backbone of a high-throughput news feed system. We organize the cache tier into **5 specialized layers**:

```mermaid
flowchart LR
    NFS["News Feed Service"]
    NFS <--> L1[("1. News Feed Cache")]
    NFS <--> L2[("2. Content Cache (Hot + Normal)")]
    NFS <--> L3[("3. Social Graph Cache")]
    NFS <--> L4[("4. Action Cache")]
    NFS <--> L5[("5. Counters Cache")]
```

| Cache Layer | Purpose |
| --- | --- |
| **1. News Feed** | Stores lists of `post_id`s belonging to each user's feed. |
| **2. Content** | Stores full post data; viral/popular posts are kept in a dedicated **hot cache**. |
| **3. Social Graph** | Stores user relationship data (`follower` and `following` lists). |
| **4. Action** | Stores user interaction states (whether a user liked, replied to, or shared a post). |
| **5. Counters** | Stores aggregate counters for likes, replies, followers, and followings. |

---

## Step 4: Wrap up & additional talking points

There is no single "one-size-fits-all" news feed architecture—every design involves trade-offs between read latency, write amplification, and storage costs. If time remains in the interview, consider discussing:

* **Scaling the database:**
  * Vertical vs. horizontal scaling
  * SQL vs. NoSQL trade-offs
  * Master-slave replication and read replicas
  * Consistency models (eventual consistency for feeds vs. strong consistency for user auth)
  * Database sharding (e.g., sharding posts and feeds by `user_id` or `post_id`)
* **System-wide best practices:**
  * Keep the **web tier stateless** for effortless horizontal scaling.
  * **Cache aggressively** across all 5 cache layers.
  * Deploy across **multiple data centers** for geographic locality and high availability.
  * **Decouple components** using message queues to absorb write spikes.
  * **Monitor key metrics:** Peak QPS, fanout latency, cache hit ratios, and end-to-end feed refresh latency.

## Quick-reference terms

* **Fanout on Write (Push):** Pre-computing feeds at write time by pushing new post IDs into every friend's feed cache.
* **Fanout on Read (Pull):** Building feeds dynamically at read time when a user opens their feed.
* **Hotkey Problem:** Severe write bottleneck caused when a celebrity with millions of followers publishes a post under a pure push model.
* **Feed Hydration:** Enriching a list of raw `post_id`s with complete user profiles, post text, media URLs, and engagement counters before returning JSON to the client.
* **Graph Database:** Specialized database optimized for storing and traversing user relationships (friends, followers).