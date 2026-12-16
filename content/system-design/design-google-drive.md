---
title: "Design Google Drive"
description: "A full tutorial on designing Google Drive: requirements, estimation, APIs, block servers, delta sync, metadata schema, upload and download flows, notifications, storage savings and failure handling."
category: "System Design"
slug: "design-google-drive"
date: "2026-12-15"
readTime: "15 min read"
featured: false
---

# Design Google Drive

Cloud storage services such as **Google Drive, Dropbox, OneDrive and iCloud** let you store documents, photos, videos and other files in the cloud, access them from any computer, phone or tablet, and share them with friends, family and coworkers.

This tutorial builds the system the way the interview does: start with a single server, hit its limits, then scale it into a full design.

## Step 1: Understand the problem and establish design scope

Designing Google Drive is a huge project, so narrow the scope with questions first.

| Question | Answer |
|---|---|
| Most important features? | Upload and download files, file sync, notifications |
| Mobile, web, or both? | Both |
| Supported file formats? | Any file type |
| Do files need encryption? | Yes, files in storage must be **encrypted** |
| File size limit? | Files must be **10 GB or smaller** |
| How many users? | **10M DAU** |

### Features in scope

- **Add files** (the easiest way is drag and drop).
- **Download files.**
- **Sync files across multiple devices.** A file added on one device automatically appears on the others.
- **See file revisions.**
- **Share files** with friends, family and coworkers.
- **Send notifications** when a file is edited, deleted, or shared with you.

**Out of scope:** Google Docs style real-time editing and collaboration (multiple people editing the same document at once).

### Non-functional requirements

- **Reliability:** data loss is unacceptable for a storage system.
- **Fast sync speed:** slow syncing makes users abandon the product.
- **Low bandwidth usage:** unnecessary traffic upsets users, especially on mobile data plans.
- **Scalability:** handle high traffic volumes.
- **High availability:** the system keeps working when some servers are offline, slow, or hit network errors.

### Back-of-the-envelope estimation

**Assumptions**

- 50 million signed-up users, 10 million DAU.
- Each user gets 10 GB of free space.
- Users upload 2 files per day, average file size 500 KB.
- Read to write ratio of 1:1.

**Calculations**

- Total space allocated = 50 million × 10 GB = **500 PB**
- Upload QPS = 10 million × 2 uploads / 24 hours / 3600 seconds ≈ **240**
- Peak QPS = 2 × QPS = **480**

## Step 2: Propose a high-level design and get buy-in

Rather than drawing the final diagram immediately, start with **one server** and scale it up. This revisits many topics from earlier chapters.

### The single server setup

- A **web server** (for example Apache) to upload and download files.
- A **database** (for example MySQL) for metadata: user data, login info, file info.
- A **storage system** for files (say 1 TB), with a root directory such as `drive/`.

Under `drive/` there is one directory per user, called a **namespace**. Each namespace holds all of that user's uploaded files. Files keep their original names, and any file or folder is uniquely identified by **namespace + relative path**.

```mermaid
flowchart LR
    C(["Client: web or mobile"]) --> S["Web server: upload and download"]
    S --> DB[("Metadata DB (MySQL)")]
    S --> FS[("File storage: drive/ directory")]
    FS --> N1["drive/namespace_user1/recipes/soup/best_soup.txt"]
    FS --> N2["drive/namespace_user2/..."]
```

### APIs

All APIs require **user authentication** and use **HTTPS**. SSL protects data in transit between client and backend servers. There are three main APIs.

**1. Upload a file**

Two upload types are supported:

- **Simple upload:** for small files.
- **Resumable upload:** for large files where network interruption is likely.

```text
POST https://api.example.com/files/upload?uploadType=resumable
Params:
  uploadType=resumable
  data: the local file to be uploaded
```

A resumable upload has 3 steps:

1. Send the initial request to get the **resumable URL**.
2. Upload the data and **monitor the upload state**.
3. If the upload is disturbed, **resume** it.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: 1. Initial request (uploadType=resumable)
    S-->>C: Resumable URL
    C->>S: 2. Upload data and monitor state
    Note over C,S: Network interruption
    C->>S: 3. Ask for upload state and resume from last byte
    S-->>C: Upload complete
```

**2. Download a file**

```json
GET https://api.example.com/files/download
{
  "path": "/recipes/soup/best_soup.txt"
}
```

**3. Get file revisions**

```json
GET https://api.example.com/files/list_revisions
{
  "path": "/recipes/soup/best_soup.txt",
  "limit": 20
}
```

`limit` is the maximum number of revisions to return.

### Moving away from a single server

**Problem 1: running out of space.** Only 10 MB left means users cannot upload. First fix: **shard** the data across several storage servers, for example by `user_id`.

```mermaid
flowchart LR
    W["Web servers"] --> H{"user_id mod N"}
    H --> S1[("Storage server 1")]
    H --> S2[("Storage server 2")]
    H --> S3[("Storage server N")]
```

**Problem 2: risk of data loss on a storage outage.** Fix: store files in **Amazon S3**, an object storage service with industry-leading scalability, availability, security and performance (used by companies such as Netflix and Airbnb). S3 supports **same-region and cross-region replication**. A *region* is a geographic area with AWS data centers, and a *bucket* is like a folder. Redundant copies in several regions guard against data loss.

```mermaid
flowchart LR
    subgraph Region1["Region 1"]
        B1[("S3 bucket")]
        B1R[("Replica in same region")]
    end
    subgraph Region2["Region 2"]
        B2[("Cross-region replica")]
    end
    B1 --> B1R
    B1 --> B2
```

**Further improvements**

- **Load balancer:** distributes traffic evenly and redistributes it if a web server fails.
- **Web servers:** with a load balancer in front, add or remove servers based on traffic.
- **Metadata database:** move it off the server to remove a single point of failure, then add **replication and sharding** for availability and scalability.
- **File storage:** S3, replicated across two separate geographic regions for availability and durability.

```mermaid
flowchart LR
    C(["Clients"]) --> LB["Load balancer"]
    LB --> W1["Web server 1"]
    LB --> W2["Web server 2"]
    LB --> W3["Web server N"]
    W1 --> M[("Metadata DB: replicated and sharded")]
    W2 --> M
    W3 --> M
    W1 --> S3[("Amazon S3: multi-region")]
    W2 --> S3
    W3 --> S3
```

The web servers, metadata database and file storage are now **decoupled** from the single server.

### Sync conflicts

When two users modify the same file or folder at the same time, a **sync conflict** happens.

**Strategy: the first version processed wins.** The version processed later gets a conflict. The later user is shown **both copies**: their local copy and the latest server version. They can **merge** the two or **override** one with the other.

```mermaid
sequenceDiagram
    participant U1 as User 1
    participant S as System
    participant U2 as User 2
    U1->>S: Update file (processed first)
    U2->>S: Update same file at the same time
    S-->>U1: Success, new version stored
    S-->>U2: Sync conflict
    S-->>U2: Show local copy and latest server version
    U2->>S: Merge both or override one with the other
```

Keeping a document in sync while many people edit it live is a much harder problem (real-time collaboration) and is out of scope here.

### High-level design

```mermaid
flowchart TB
    U(["User: browser or mobile app"]) --> LB["Load balancer"]
    U --> BS["Block servers"]
    U <-.->|"long polling"| NS["Notification service"]
    LB --> API["API servers"]
    API --> MC[("Metadata cache")]
    API --> MDB[("Metadata database")]
    API --> NS
    BS --> CS[("Cloud storage: S3")]
    CS --> CO[("Cold storage")]
    BS --> API
    NS --> OBQ[["Offline backup queue"]]
```

**Components**

| Component | Role |
|---|---|
| **User** | Uses the system through a browser or mobile app |
| **Block servers** | Upload blocks to cloud storage. A file is split into blocks, each with a unique **hash** stored in the metadata DB. Each block is an independent object stored in S3. To rebuild a file, join its blocks in order. Block size: up to **4 MB** (Dropbox's maximum is the reference) |
| **Cloud storage** | Holds the file blocks (S3) |
| **Cold storage** | Cheaper storage for **inactive data**, files not accessed for a long time |
| **Load balancer** | Evenly distributes requests among API servers |
| **API servers** | Everything except the upload flow: authentication, user profile, updating file metadata, etc. |
| **Metadata database** | Metadata of users, files, blocks, versions. Files themselves live in cloud storage |
| **Metadata cache** | Caches some metadata for fast retrieval |
| **Notification service** | A **publisher/subscriber** system that tells clients when a file is added, edited or removed so they can pull the latest changes |
| **Offline backup queue** | Stores change info for offline clients so they sync when they come back online |

## Step 3: Design deep dive

Topics: block servers, strong consistency, metadata database, upload flow, download flow, notification service, saving storage space and failure handling.

### Block servers

For large files that change often, sending the whole file each time wastes bandwidth. Two optimizations:

- **Delta sync:** when a file changes, only the **modified blocks** are synced, not the whole file.
- **Compression:** compress blocks to cut size. Text files use `gzip` or `bzip2`; images and videos need different algorithms.

Block servers do the heavy lifting. For a new file they:

1. **Split** the file into blocks.
2. **Compress** each block.
3. **Encrypt** each block before it leaves for storage.
4. **Upload** the blocks to cloud storage.

```mermaid
flowchart LR
    F["Original file"] --> SP["Split into blocks"]
    SP --> CP["Compress each block"]
    CP --> EN["Encrypt each block"]
    EN --> UP[("Upload to cloud storage")]
```

**Delta sync example:** a file has 6 blocks, and blocks 2 and 5 changed. Only those two are uploaded.

```mermaid
flowchart LR
    subgraph Local["Edited file on the client"]
        B1["Block 1"]
        B2["Block 2: changed"]
        B3["Block 3"]
        B4["Block 4"]
        B5["Block 5: changed"]
        B6["Block 6"]
    end
    B2 ==>|"uploaded"| CS[("Cloud storage")]
    B5 ==>|"uploaded"| CS
    classDef changed fill:#fde68a,stroke:#d97706,color:#0f172a
    class B2,B5 changed
```

### High consistency requirement

The system requires **strong consistency** by default. It is unacceptable for different clients to see different versions of a file at the same time. That applies to the **metadata cache** and the **database**.

- Memory caches use **eventual consistency** by default, so replicas can differ. To get strong consistency you need to:
  - Keep **cache replicas and the master consistent**.
  - **Invalidate the cache on database writes**, so cache and database hold the same value.
- **Relational databases** give strong consistency easily through **ACID** (Atomicity, Consistency, Isolation, Durability). **NoSQL** databases do not support ACID by default, so you must build it into the synchronization logic.
- **Choice:** a **relational database**, because ACID is built in.

### Metadata database schema (simplified)

```mermaid
erDiagram
    USER ||--o{ DEVICE : has
    USER ||--o{ NAMESPACE : owns
    NAMESPACE ||--o{ FILE : contains
    FILE ||--o{ FILE_VERSION : has
    FILE_VERSION ||--o{ BLOCK : "is made of"
    DEVICE ||--o{ FILE_VERSION : "creates"

    USER {
        bigint user_id PK
        varchar user_name
        varchar email
        varchar profile_photo
    }
    DEVICE {
        bigint device_id PK
        bigint user_id FK
        varchar push_id
        datetime last_logged_in_at
    }
    NAMESPACE {
        bigint namespace_id PK
        bigint user_id FK
    }
    FILE {
        bigint file_id PK
        varchar file_name
        varchar relative_path
        boolean is_directory
        bigint latest_version
        varchar checksum
        bigint namespace_id FK
    }
    FILE_VERSION {
        bigint id PK
        bigint file_id FK
        bigint device_id FK
        int version_number
        datetime last_modified
    }
    BLOCK {
        bigint block_id PK
        bigint file_version_id FK
        int block_order
        varchar block_hash
    }
```

| Table | Purpose |
|---|---|
| **User** | Basic user info: username, email, profile photo |
| **Device** | Device info. `push_id` is used for mobile push notifications. A user can have **multiple devices** |
| **Namespace** | The root directory of a user |
| **File** | Everything about the **latest** version of a file |
| **File_version** | Version history of a file. Existing rows are **read-only** to protect the integrity of revision history |
| **Block** | Everything about a file block. Any version of a file can be rebuilt by joining its blocks **in the correct order** |

The field lists above are a simplified illustration. The point is the relationships: user, namespace, file, version, block.

### Upload flow

When a client uploads a file, **two requests run in parallel**, both from client 1:

1. **Add file metadata.**
2. **Upload the file** to cloud storage.

```mermaid
sequenceDiagram
    participant C1 as Client 1
    participant API as API servers
    participant DB as Metadata DB
    participant NS as Notification service
    participant C2 as Client 2
    participant BS as Block servers
    participant CS as Cloud storage

    par Add file metadata
        C1->>API: 1. Add metadata of the new file
        API->>DB: 2. Store metadata, status = pending
        API->>NS: 3. A new file is being added
        NS-->>C2: 4. Notify: file is being uploaded
    and Upload file content
        C1->>BS: 2.1 Upload file content
        BS->>CS: 2.2 Chunk, compress, encrypt, upload blocks
        CS->>API: 2.3 Upload completion callback
        API->>DB: 2.4 Change status to uploaded
        API->>NS: 2.5 File status changed to uploaded
        NS-->>C2: 2.6 Notify: file fully uploaded
    end
```

Editing a file follows a very similar flow.

### Download flow

Triggered when a file is added or edited elsewhere. How does a client find out?

- **Client online:** the **notification service** tells it that changes were made so it should pull the latest data.
- **Client offline:** the changes are saved in the **cache / offline backup queue**. When the client comes back online it pulls them.

Once a client knows about a change, it first requests **metadata** via the API servers, then downloads the **blocks** to rebuild the file.

```mermaid
sequenceDiagram
    participant NS as Notification service
    participant C2 as Client 2
    participant API as API servers
    participant DB as Metadata DB
    participant BS as Block servers
    participant CS as Cloud storage

    NS-->>C2: 1. A file changed somewhere else
    C2->>API: 2. Fetch metadata of the changes
    API->>DB: 3. Read metadata
    DB-->>API: 4. Return metadata
    API-->>C2: 5. Metadata returned to the client
    C2->>BS: 6. Request blocks to download
    BS->>CS: 7. Download blocks
    CS-->>BS: 8. Return blocks
    BS-->>C2: 9. Client downloads all new blocks and rebuilds the file
```

### Notification service

Any local file change must be communicated to other clients to **reduce conflicts**. Two options:

| | Long polling | WebSocket |
|---|---|---|
| Direction | Server to client (client re-asks) | Persistent, **bi-directional** |
| Used by | **Dropbox** | Real-time chat apps |
| Fit for Drive | **Chosen** | Overkill |

**Why long polling:**

1. Notification traffic is **not bi-directional**: the server tells the client about changes, not the other way round.
2. WebSocket suits real-time bi-directional communication like chat. Drive notifications are **infrequent with no bursts of data**.

**How it works**

- Each client keeps a **long poll connection** open to the notification service.
- When a change is detected, the server responds and the connection closes. The client then connects to the metadata server to **download the latest changes**.
- After a response **or a timeout**, the client **immediately opens a new long poll request** to keep the channel alive.

```mermaid
sequenceDiagram
    participant C as Client
    participant NS as Notification service
    participant API as API servers
    loop Keep the channel open
        C->>NS: Open long poll connection
        alt A change is detected
            NS-->>C: Response: file changed
            C->>API: Fetch latest metadata and blocks
        else Timeout reached
            NS-->>C: Timeout response
        end
    end
```

### Save storage space

Version history is stored across multiple data centers, so storage fills quickly. Three techniques:

1. **De-duplicate data blocks.** Remove redundant blocks at the **account level**. Two blocks are identical if they have the **same hash value**.
2. **Adopt an intelligent backup strategy.**
   - **Set a limit** on the number of stored versions. When the limit is reached, the oldest version is replaced by the newest.
   - **Keep valuable versions only.** A heavily edited document could be saved 1,000+ times in a short period, so limit saved versions and **give more weight to recent versions**. Experiment to find the best number.
3. **Move infrequently used data to cold storage.** Cold data is inactive for months or years. Services like **Amazon S3 Glacier** are much cheaper than S3.

```python
import hashlib

BLOCK_SIZE = 4 * 1024 * 1024  # 4 MB

def split_into_blocks(path):
    with open(path, "rb") as f:
        while chunk := f.read(BLOCK_SIZE):
            yield hashlib.sha256(chunk).hexdigest(), chunk

stored_hashes = set()  # blocks already stored for this account

def blocks_to_upload(path):
    for block_hash, chunk in split_into_blocks(path):
        if block_hash in stored_hashes:
            continue          # de-duplicated: identical block already stored
        stored_hashes.add(block_hash)
        yield block_hash, chunk   # compress, encrypt, then upload
```

### Failure handling

| Failure | How to handle it |
|---|---|
| **Load balancer** | The **secondary** load balancer becomes active. Balancers monitor each other with a **heartbeat**, a periodic signal; one that stops sending it is considered failed |
| **Block server** | Other block servers pick up the unfinished or pending jobs |
| **Cloud storage** | S3 buckets are replicated across **different regions**; fetch from another region if needed |
| **API server** | Stateless, so the load balancer redirects traffic to other API servers |
| **Metadata cache** | Cache servers are replicated; use other nodes and bring up a replacement |
| **Metadata DB: master down** | **Promote a slave** to master and bring up a new slave |
| **Metadata DB: slave down** | Use another slave for reads and bring up a replacement |
| **Notification service** | Each server holds many long poll connections (over **1 million per machine**, per Dropbox's 2012 talk). If one fails, clients must **reconnect to another server**, which is **slow** because not all connections can be re-established at once |
| **Offline backup queue** | Queues are replicated; consumers may need to **re-subscribe** to the backup queue |

## Step 4: Wrap up

The interesting parts of the design are the combination of **strong consistency, low bandwidth usage and fast sync**. The design has two flows: **managing file metadata** and **file sync**. The **notification service** keeps clients up to date through long polling.

There is no perfect solution. Know the **trade-offs** of your choices.

### Alternative: upload directly from the client to cloud storage

```mermaid
flowchart LR
    subgraph Ours["Our design"]
        A1(["Client"]) --> A2["Block servers: chunk, compress, encrypt"] --> A3[("Cloud storage")]
    end
    subgraph Alt["Alternative"]
        B1(["Client: chunk, compress, encrypt"]) --> B3[("Cloud storage")]
    end
```

| | Via block servers (our design) | Direct from client |
|---|---|---|
| Upload speed | File is transferred twice (client to block server to storage) | **Faster**: transferred only once |
| Chunking, compression, encryption logic | **Centralized** in block servers | Must be re-implemented on **iOS, Android and Web**: error-prone and costly |
| Security | Encryption stays on trusted servers | A client can be **hacked or manipulated**, so client-side encryption is not ideal |

### Another evolution: a presence service

Move **online/offline logic** out of the notification servers into a separate **presence service**. Other services can then reuse online/offline functionality easily.

## Key takeaways

- Start from a single server, then **decouple** web servers, metadata DB and file storage.
- Store files in **S3** (multi-region replication), metadata in a **relational DB** (strong consistency, ACID).
- **Block servers** split files into blocks (up to 4 MB), compress and encrypt them, and enable **delta sync**.
- Conflict policy: **first processed wins**, the second user gets both versions to merge.
- **Long polling** for notifications, because the flow is one-directional and infrequent.
- Save space with **block de-duplication**, **version limits** and **cold storage**.
- Plan for the failure of **every** component.

## Common interview questions

- What features and scale did you assume, and why 10 GB per user and 10 GB max file size?
- Why split files into blocks? How do blocks help with delta sync, de-duplication and resumable uploads?
- How do you resolve a sync conflict when two users edit the same file?
- Why choose a relational database for metadata instead of NoSQL?
- How do you keep the cache and the database strongly consistent?
- Long polling vs WebSocket: why long polling for notifications?
- How would you reduce the storage cost of file version history?
- What happens when a block server, a notification server, or the metadata master fails?
- Should clients upload directly to cloud storage? What are the trade-offs?

## Quick-reference terms

- **Namespace:** a user's root directory.
- **Block:** a chunk of a file (up to 4 MB), stored as an independent object.
- **Block server:** splits, compresses, encrypts and uploads blocks.
- **Delta sync:** transferring only the modified blocks of a file.
- **Resumable upload:** an upload that can continue after a network interruption.
- **Strong consistency:** all clients always see the same data.
- **ACID:** Atomicity, Consistency, Isolation, Durability.
- **Long polling:** the client holds a request open until the server has news or a timeout hits.
- **Cold storage:** cheap storage for rarely accessed data (for example S3 Glacier).
- **De-duplication:** storing identical blocks (same hash) only once.
- **Heartbeat:** a periodic signal used to detect failed servers.
- **Presence service:** a separate service tracking whether users are online or offline.
