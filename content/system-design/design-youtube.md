---
title: "Design YouTube"
description: "A full tutorial on designing a video streaming platform like YouTube: upload and streaming flows, transcoding with a DAG, optimizations for speed, safety and cost, error handling and live streaming."
category: "System Design"
slug: "design-youtube"
date: "2026-12-15"
readTime: "15 min read"
featured: false
---

# Design YouTube

The solution to this question also applies to other video sharing platforms such as **Netflix and Hulu**.

YouTube looks simple: creators upload videos and viewers click play. Underneath is a lot of complex technology. Some 2020 statistics show the scale:

- **2 billion** monthly active users.
- **5 billion** videos watched per day.
- **73%** of US adults use YouTube.
- **50 million** creators.
- **$15.1 billion** ad revenue in 2019, up 36% from 2018.
- **37%** of all mobile internet traffic.
- Available in **80 languages**.

YouTube is enormous, global and makes a lot of money.

## Step 1: Understand the problem and establish design scope

YouTube offers many features (comment, share, like, playlists, subscriptions), but you cannot design everything in 45 to 60 minutes, so narrow the scope.

| Question | Answer |
|---|---|
| Important features? | **Upload a video and watch a video** |
| Clients to support? | Mobile apps, web browsers, **smart TV** |
| Daily active users? | **5 million** |
| Average daily time spent? | **30 minutes** |
| International users? | Yes, a large percentage |
| Supported resolutions and formats? | Most resolutions and formats |
| Encryption required? | Yes |
| Video size limit? | Small to medium videos, **max 1 GB** |
| Can we use existing cloud infrastructure (Amazon, Google, Microsoft)? | Yes, building everything from scratch is unrealistic, so **leverage cloud services** |

### Features in scope

- Ability to **upload videos fast**.
- **Smooth video streaming.**
- Ability to **change video quality**.
- **Low infrastructure cost.**
- **High availability, scalability and reliability.**
- Clients: mobile apps, web browser, smart TV.

### Back-of-the-envelope estimation

State your assumptions and confirm them with the interviewer.

**Assumptions**

- 5 million DAU.
- Users watch 5 videos per day.
- 10% of users upload 1 video per day.
- Average video size is 300 MB.

**Storage**

- Daily storage = 5 million × 10% × 300 MB = **150 TB per day**

**CDN cost** (you pay for data transferred out of the CDN)

Using Amazon CloudFront, assuming 100% of traffic is served from the US at about **$0.02 per GB**, and counting only streaming:

- 5 million × 5 videos × 0.3 GB × $0.02 = **$150,000 per day**

Serving video from a CDN costs a lot. Even with big-customer discounts, the cost is substantial, so the deep dive covers ways to reduce it.

## Step 2: Propose a high-level design and get buy-in

The interviewer recommends using **existing cloud services**, namely a **CDN** and **blob storage**.

**Why not build everything ourselves?**

- Interviews are about **choosing the right technology**, not explaining how it works inside. Saying "blob storage for source videos" is enough; designing blob storage would be overkill.
- Building a scalable blob store or CDN is **extremely complex and costly**. Even **Netflix** uses Amazon's cloud services and **Facebook** uses Akamai's CDN.

At the highest level there are three components:

```mermaid
flowchart LR
    C(["Client: computer, phone, smart TV"]) -->|"stream video"| CDN[("CDN")]
    C -->|"everything else"| API["API servers"]
```

- **Client:** watches YouTube on a computer, mobile phone or smart TV.
- **CDN:** videos are stored in the CDN. Pressing play streams from the CDN.
- **API servers:** everything except video streaming: feed recommendations, generating the video upload URL, updating the metadata DB and cache, user signup, and so on.

The interviewer is interested in two flows: **video uploading** and **video streaming**.

### Video uploading flow

```mermaid
flowchart TB
    U(["User"]) --> LB["Load balancer"]
    LB --> API["API servers"]
    API --> MC[("Metadata cache")]
    API --> MDB[("Metadata DB")]
    U ==>|"upload video"| OS[("Original storage: blob")]
    OS --> TS["Transcoding servers"]
    TS --> TRS[("Transcoded storage: blob")]
    TRS --> CDN[("CDN")]
    TS --> CQ[["Completion queue"]]
    CQ --> CH["Completion handler: workers"]
    CH --> MC
    CH --> MDB
```

**Components**

| Component | Role |
|---|---|
| **User** | Watches YouTube on a computer, phone or smart TV |
| **Load balancer** | Evenly distributes requests across API servers |
| **API servers** | Handle all user requests except video streaming |
| **Metadata DB** | Stores video metadata. **Sharded and replicated** for performance and availability |
| **Metadata cache** | Caches video metadata and user objects for performance |
| **Original storage** | A **blob storage** system for the original videos. A BLOB (Binary Large Object) is a collection of binary data stored as a single entity |
| **Transcoding servers** | Convert a video into other formats (MPEG, HLS, etc.) that give the best stream for each device and bandwidth. Also called video **encoding** |
| **Transcoded storage** | Blob storage for the transcoded video files |
| **CDN** | Caches videos; playback streams from it |
| **Completion queue** | A message queue holding **transcoding completion events** |
| **Completion handler** | Workers that pull events from the completion queue and update the metadata cache and DB |

The flow splits into **two processes running in parallel**: (a) upload the actual video, (b) update the video metadata (URL, size, resolution, format, user info).

#### Flow a: upload the actual video

```mermaid
sequenceDiagram
    participant C as Client
    participant OS as Original storage
    participant T as Transcoding servers
    participant TS as Transcoded storage
    participant CDN as CDN
    participant Q as Completion queue
    participant H as Completion handler
    participant DB as Metadata DB and cache
    participant API as API servers

    C->>OS: 1. Upload video
    T->>OS: 2. Fetch video and transcode
    par After transcoding completes
        T->>TS: 3a. Send transcoded videos
        TS->>CDN: 3a.1 Distribute to CDN
    and
        T->>Q: 3b. Queue completion event
        H->>Q: 3b.1 Pull event data
        H->>DB: 3b.1.a/b Update metadata DB and cache
    end
    API-->>C: 4. Video uploaded and ready for streaming
```

#### Flow b: update the metadata

While the file uploads to original storage, the client **in parallel** sends a request with the video metadata (file name, size, format, and so on). API servers update the **metadata cache and database**.

```mermaid
flowchart LR
    C(["Client"]) -->|"file name, size, format"| API["API servers"]
    API --> MC[("Metadata cache")]
    API --> MDB[("Metadata DB")]
```

### Video streaming flow

- **Downloading** copies the whole video to your device.
- **Streaming** means your device continuously receives video from a remote source and loads **a little data at a time**, so you can watch immediately and continuously.

#### Streaming protocols

A **streaming protocol** is a standardized way to control data transfer for video streaming. Popular ones:

- **MPEG-DASH:** Moving Picture Experts Group, Dynamic Adaptive Streaming over HTTP.
- **Apple HLS:** HTTP Live Streaming.
- **Microsoft Smooth Streaming.**
- **Adobe HTTP Dynamic Streaming (HDS).**

You do not need to memorize them. What matters: different protocols support different encodings and players, so **choose the protocol that fits your use cases**.

Videos are streamed **directly from the CDN**. The **edge server closest to the viewer** delivers the video, so latency is very low.

```mermaid
flowchart LR
    V(["Viewer: phone, web, smart TV"]) -->|"streaming protocol: DASH, HLS"| E["Closest CDN edge server"]
    E -.->|"cache miss"| TS[("Transcoded storage")]
```

## Step 3: Design deep dive

We refine both flows with important optimizations and error handling.

### Video transcoding

A recorded video has the format its camera or phone gave it. To play smoothly everywhere, it must be encoded into compatible **bitrates and formats**. **Bitrate** is the rate at which bits are processed over time. Higher bitrate generally means higher quality, but needs more processing power and faster internet.

**Why transcode**

- **Raw video takes huge space.** An hour of HD video at 60 fps can take a few hundred GB.
- **Compatibility:** many devices and browsers support only certain formats.
- **Quality vs bandwidth:** deliver higher resolution to users with high bandwidth and lower resolution to users with low bandwidth.
- **Changing networks:** especially on mobile, quality must switch automatically or manually to keep playback continuous.

**Encoding formats have two parts**

| Part | Meaning | Examples |
|---|---|---|
| **Container** | A basket holding the video, audio and metadata. Shown by the file extension | `.avi`, `.mov`, `.mp4` |
| **Codec** | Compression and decompression algorithm that reduces size while preserving quality | H.264, VP9, HEVC |

### Directed acyclic graph (DAG) model

Transcoding is **computationally expensive and slow**, and creators have different needs: some want watermarks, some provide their own thumbnails, some upload HD and others do not.

To support different pipelines with high parallelism, add an abstraction that lets **client programmers define the tasks**. Facebook's streaming video engine uses a **DAG programming model** that defines tasks in **stages** that run sequentially or in parallel. We adopt a similar model.

```mermaid
flowchart LR
    O["Original video"] --> SPLIT{"Split"}
    SPLIT --> V["Video"]
    SPLIT --> A["Audio"]
    SPLIT --> M["Metadata"]
    V --> INS["Inspection"]
    INS --> VE["Video encoding: 360p, 720p, 1080p"]
    INS --> TH["Thumbnail"]
    V --> WM["Watermark"]
    A --> AE["Audio encoding"]
    VE --> ASM["Assemble"]
    TH --> ASM
    WM --> ASM
    AE --> ASM
    M --> ASM
    ASM --> OUT["Encoded video, for example funny_720p.mp4"]
```

**Tasks that can be applied**

- **Inspection:** make sure the video has good quality and is not malformed.
- **Video encodings:** convert to different resolutions, codecs, bitrates, and so on.
- **Thumbnail:** uploaded by the user or generated automatically.
- **Watermark:** an image overlay with identifying information about the video.

The exact graph in the book's figure is not reproduced in the text, so the diagram above is a representative DAG built from the tasks described.

### Video transcoding architecture

Six main components: **preprocessor, DAG scheduler, resource manager, task workers, temporary storage, and encoded video** (the output).

```mermaid
flowchart LR
    ORIG[("Original video")] --> PRE["Preprocessor"]
    PRE --> DAGS["DAG scheduler"]
    DAGS --> RM["Resource manager"]
    RM --> TW["Task workers"]
    TW --> ENC[("Encoded video")]
    PRE <--> TMP[("Temporary storage: cache for metadata, blob for video and audio")]
    TW <--> TMP
```

#### 1. Preprocessor

The preprocessor has four responsibilities:

1. **Video splitting.** Split the stream into smaller **GOP (Group of Pictures)** aligned chunks. A GOP is a group of frames in a specific order, usually a few seconds long, and **each chunk is an independently playable unit**.
2. **Support for old clients.** Some older mobile devices or browsers cannot split videos, so the preprocessor splits by GOP alignment for them.
3. **DAG generation.** It builds the DAG from **configuration files** that client programmers write.
4. **Cache data.** It acts as a cache for segmented videos. For reliability it stores **GOPs and metadata in temporary storage**, so if encoding fails the system can **retry from persisted data**.

#### 2. DAG scheduler

The DAG scheduler splits the graph into **stages of tasks** and puts them in the **task queue** of the resource manager.

```mermaid
flowchart LR
    subgraph Stage1["Stage 1"]
        S1V["Video"]
        S1A["Audio"]
        S1M["Metadata"]
    end
    subgraph Stage2["Stage 2"]
        S2VE["Video encoding"]
        S2TH["Thumbnail"]
        S2AE["Audio encoding"]
    end
    S1V --> S2VE
    S1V --> S2TH
    S1A --> S2AE
```

- **Stage 1:** split into video, audio and metadata.
- **Stage 2:** the video splits into **video encoding** and **thumbnail** tasks; the audio needs **audio encoding**.

#### 3. Resource manager

It manages the **efficiency of resource allocation** and contains three queues and a task scheduler.

| Part | Role |
|---|---|
| **Task queue** | Priority queue of tasks to be executed |
| **Worker queue** | Priority queue with worker utilization info |
| **Running queue** | Info about running tasks and the workers running them |
| **Task scheduler** | Picks the optimal task and worker, and instructs the worker to run the job |

```mermaid
flowchart TB
    TQ[["Task queue: priority"]] -->|"1. highest priority task"| TSCH["Task scheduler"]
    WQ[["Worker queue: priority, utilization info"]] -->|"2. optimal worker"| TSCH
    TSCH -->|"3. instruct worker to run the task"| TW["Task workers"]
    TSCH -->|"4. bind task and worker"| RQ[["Running queue"]]
    TW -->|"5. job done: remove from running queue"| RQ
```

#### 4. Task workers

They run the tasks defined in the DAG. **Different workers may run different tasks** (watermark, encoding, thumbnail, merge).

#### 5. Temporary storage

Several storage systems are used. The choice depends on **data type, size, access frequency and life span**.

- **Metadata:** small and frequently accessed by workers, so **cache it in memory**.
- **Video and audio data:** put in **blob storage**.
- Data in temporary storage is **freed once processing is complete**.

#### 6. Encoded video

The final output of the pipeline, for example `funny_720p.mp4`.

## System optimizations

### Speed: parallelize video uploading

Uploading a video as one unit is inefficient. Split it into smaller chunks by **GOP alignment**. This enables **fast resumable uploads** if one fails. The splitting can be done **by the client** to improve upload speed.

```mermaid
flowchart LR
    V["Original video"] --> SP["Client splits by GOP alignment"]
    SP --> G1["GOP chunk 1"]
    SP --> G2["GOP chunk 2"]
    SP --> G3["GOP chunk 3"]
    G1 -->|"parallel upload"| ST[("Storage")]
    G2 -->|"parallel upload"| ST
    G3 -->|"parallel upload"| ST
```

### Speed: place upload centers close to users

Set up **multiple upload centers across the globe**. US users upload to the North America center, users in China to the Asian center. **CDN is used as the upload centers.**

```mermaid
flowchart LR
    US(["User in the US"]) --> NA["Upload center: North America"]
    CN(["User in China"]) --> AS["Upload center: Asia"]
    NA --> ST[("Original storage")]
    AS --> ST
```

### Speed: parallelism everywhere

Low latency needs a **loosely coupled system with high parallelism**. In the original flow from original storage to the CDN, each step's output is the next step's input, which makes parallelism hard.

Introducing **message queues** removes the waiting: the encoding module no longer needs the download module's output. If there are events in the queue, encoding runs those jobs in parallel.

```mermaid
flowchart LR
    subgraph Before["Before: tightly coupled"]
        B1["Download module"] --> B2["Encoding module"] --> B3["Upload to CDN module"]
    end
    subgraph After["After: message queues in between"]
        A1["Download module"] --> Q1[["Queue"]] --> A2["Encoding module: runs jobs in parallel"] --> Q2[["Queue"]] --> A3["Upload to CDN module"]
    end
```

### Safety: pre-signed upload URL

To make sure **only authorized users upload to the right location**, use a **pre-signed URL**. This is the S3 term; Azure blob storage has the same feature called a **Shared Access Signature**.

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API servers
    participant OS as Original storage
    C->>API: 1. HTTP request for a pre-signed URL
    API-->>C: 2. Pre-signed URL with permission for that object
    C->>OS: 3. Upload the video using the pre-signed URL
```

### Safety: protect your videos

Creators fear their videos will be stolen. Three options:

- **DRM (digital rights management):** Apple FairPlay, Google Widevine, Microsoft PlayReady.
- **AES encryption:** encrypt the video and configure an **authorization policy**. It is decrypted on playback, so only authorized users can watch it.
- **Visual watermarking:** an image overlay (company logo or name) with identifying information.

### Cost saving

The CDN is crucial but **expensive**. YouTube video streams follow a **long-tail distribution**: a few popular videos are watched a lot, while many others have few or no viewers. Optimizations based on that:

1. **Serve only the most popular videos from the CDN**, and the rest from **high-capacity storage video servers**.
2. For less popular content, **do not store many encoded versions**. Short videos can be **encoded on demand**.
3. Some videos are popular only in certain regions, so **do not distribute them to other regions**.
4. **Build your own CDN like Netflix** and **partner with ISPs** (Comcast, AT&T, Verizon, and others). ISPs are close to users, so this improves viewing quality and reduces bandwidth charges. It is a giant project but can make sense for large streaming companies.

```mermaid
flowchart TB
    V(["Viewer requests a video"]) --> P{"Popular video?"}
    P -->|"yes: popular"| CDN[("CDN: all encoded versions")]
    P -->|"no: long tail"| HS["High-capacity video servers: few versions, encode on demand"]
```

All of this depends on content popularity, access patterns and video size, so **analyze historical viewing patterns before optimizing**.

### Error handling

Errors are unavoidable at large scale. Handle them gracefully and recover fast. There are two types:

- **Recoverable error** (for example a segment fails to transcode): **retry a few times**. If it keeps failing and the system believes it cannot recover, return a proper error code to the client.
- **Non-recoverable error** (for example a malformed video): **stop the running tasks** for that video and return a proper error code to the client.

```mermaid
flowchart TB
    E(["Error occurs"]) --> T{"Recoverable?"}
    T -->|"yes"| R["Retry a few times"]
    R --> OK{"Succeeded?"}
    OK -->|"yes"| DONE["Continue processing"]
    OK -->|"no, still failing"| ERR["Return error code to the client"]
    T -->|"no"| STOP["Stop tasks for this video"] --> ERR
```

**Playbook**

| Component | What to do |
|---|---|
| **Upload error** | Retry a few times |
| **Split video error** | If old clients cannot split by GOP, send the whole video to the server, which splits it |
| **Transcoding error** | Retry |
| **Preprocessor error** | Regenerate the DAG |
| **DAG scheduler error** | Reschedule the task |
| **Resource manager queue down** | Use a replica |
| **Task worker down** | Retry the task on a new worker |
| **API server down** | Stateless, so requests go to another API server |
| **Metadata cache server down** | Data is replicated; read from other nodes and bring up a replacement |
| **Metadata DB master down** | Promote one of the slaves to master |
| **Metadata DB slave down** | Use another slave for reads and bring up a replacement |

## Step 4: Wrap up

If there is extra time, mention:

- **Scale the API tier.** API servers are stateless, so scale **horizontally**.
- **Scale the database** with **replication and sharding**.
- **Live streaming.** Video is recorded and broadcast in real time. It shares uploading, encoding and streaming with our design, but differs:

| | Our design (on demand) | Live streaming |
|---|---|---|
| Latency | Normal | **Higher latency requirement**, may need a different streaming protocol |
| Parallelism | High | **Lower requirement**, since small chunks are already processed in real time |
| Error handling | Retries are acceptable | **Different handling**: anything that takes too long is not acceptable |

- **Video takedowns.** Remove videos that violate copyright, contain pornography or show illegal acts. Some are detected during upload; others come from **user flagging**.

## Key takeaways

- **Use cloud services** (blob storage and CDN) instead of building from scratch, and say why.
- Two flows: **upload** (original storage, transcoding, transcoded storage, CDN, completion queue and handler) and **streaming** (directly from the nearest CDN edge).
- **Transcoding** produces multiple formats and bitrates, for compatibility and adaptive quality, using a **DAG** of tasks, a scheduler and a resource manager.
- Speed: **GOP-based parallel uploads**, **upload centers** near users, **message queues** for loose coupling.
- Safety: **pre-signed URLs**, **DRM, AES encryption and watermarking**.
- Cost: **long-tail** popularity means CDN for popular videos only, on-demand encoding for the rest, regional distribution, own CDN with ISPs for very large scale.
- **Retry recoverable errors**, stop on non-recoverable ones, and replicate stateful components.

## Common interview questions

- Why use a CDN and blob storage instead of building them yourself?
- Walk through what happens from the moment a user uploads a video until it is ready to watch.
- Why transcode a video? What are containers and codecs?
- What is a DAG in video processing, and why use one?
- What are the roles of the preprocessor, DAG scheduler, resource manager and task workers?
- How do you make uploads faster and resumable?
- What is a pre-signed URL, and why use it?
- How would you protect copyrighted videos?
- How do you reduce CDN cost given the long-tail access pattern?
- How do you handle a transcoding failure? Which errors are recoverable?
- How would the design change for live streaming?

## Quick-reference terms

- **Blob storage:** storage for large binary objects such as raw videos.
- **CDN:** a geographically distributed network that caches and serves content from the closest edge.
- **Transcoding (encoding):** converting a video into other formats, bitrates and resolutions.
- **Bitrate:** bits processed per unit of time; higher usually means better quality.
- **Container:** the file wrapper (`.mp4`, `.mov`, `.avi`) holding video, audio and metadata.
- **Codec:** compression and decompression algorithm (H.264, VP9, HEVC).
- **GOP (Group of Pictures):** an independently playable chunk of frames, a few seconds long.
- **DAG:** directed acyclic graph of tasks that can run sequentially or in parallel.
- **Streaming protocol:** a standard way to control video data transfer (MPEG-DASH, HLS, Smooth Streaming, HDS).
- **Pre-signed URL:** a URL granting temporary permission to upload or access a specific object.
- **DRM:** digital rights management (FairPlay, Widevine, PlayReady).
- **Long-tail distribution:** a few items are very popular while most have few views.
- **Completion queue:** a message queue of transcoding completion events.
