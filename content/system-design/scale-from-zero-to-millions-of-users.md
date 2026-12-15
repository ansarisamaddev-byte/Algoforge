---
title: "Scale From Zero to Millions of Users"
description: "Step-by-step evolution of a system from a single server to millions of users: load balancers, replication, caching, CDN, stateless tiers, sharding and more."
category: "System Design"
slug: "scale-from-zero-to-millions-of-users"
date: "2026-12-15"
readTime: "10 min read"
featured: false
---

# Scale From Zero to Millions of Users

Scaling is iterative: start simple, find the bottleneck, fix it, repeat. In an interview, walk through the stages below in order and justify each addition by the problem it solves.

## 1. Single server setup

Everything (web app, database, cache) runs on one server.

**Request flow**

1. User hits a domain name (`api.mysite.com`); DNS (a paid 3rd-party service) resolves it.
2. The IP address is returned to the browser or mobile app.
3. HTTP requests go straight to the web server.
4. The server returns HTML pages or a JSON response.

**Traffic sources:** web apps (server-side language + HTML/JS) and mobile apps (HTTP + JSON API responses).

## 2. Separate the web tier and the data tier

Put the database on its own server so each tier scales independently.

### SQL vs NoSQL

| | Relational (RDBMS) | Non-relational (NoSQL) |
|---|---|---|
| Examples | MySQL, Oracle, PostgreSQL | CouchDB, Neo4j, Cassandra, HBase, DynamoDB |
| Model | Tables and rows, supports joins | Key-value, graph, column, document stores; joins generally not supported |
| Default choice | Yes, 40+ years of proven use | Only when there is a clear reason |

**Choose NoSQL when:**

- You need super-low latency.
- Data is unstructured or non-relational.
- You only need to serialize/deserialize data (JSON, XML, YAML).
- You need to store a massive amount of data.

## 3. Vertical vs horizontal scaling

- **Vertical (scale up):** add CPU/RAM to one server. Simple, good for low traffic.
- **Horizontal (scale out):** add more servers. Preferred for large systems.

**Why vertical scaling falls short:**

- It has a hard hardware limit.
- No failover or redundancy: if the server dies, everything dies.

## 4. Load balancer

A load balancer evenly distributes traffic across web servers in a pool.

- Clients connect to the load balancer's **public IP**; web servers use **private IPs** only, so they are not reachable from the internet (better security).
- If server 1 goes down, traffic shifts to server 2 and a new healthy server is added.
- If traffic grows, add servers to the pool and the load balancer starts routing to them automatically.

**Solves:** web tier failover and availability.

## 5. Database replication

Master/slave (primary/replica) model:

- **Master** handles writes (insert, update, delete).
- **Slaves** copy data from the master and serve reads.
- Reads far outnumber writes, so there are usually more slaves than masters.

**Advantages**

- **Performance:** reads are spread across replicas, so more queries run in parallel.
- **Reliability:** data survives a disaster because it is replicated across locations.
- **High availability:** the site stays up if one database goes offline.

**Failure scenarios**

- **One slave only, and it fails:** reads go to the master temporarily; a new slave replaces it.
- **Multiple slaves, one fails:** reads go to the other healthy slaves.
- **Master fails:** a slave is promoted to master. Tricky in production because the slave may be behind, so recovery scripts are needed to fill missing data. Multi-master and circular replication help but are more complex.

## 6. Cache

A cache is fast, in-memory temporary storage for expensive or frequently accessed results. It reduces database load and can be scaled independently.

**Read-through cache flow**

1. Web server checks the cache.
2. Hit: return the data.
3. Miss: query the DB, store the result in the cache, return it.

**Considerations**

- **When to use:** data that is read often but modified rarely. Cache is volatile, so never use it as the only store for important data.
- **Expiration policy:** not too short (constant DB reloads), not too long (stale data).
- **Consistency:** the DB and cache are not updated in a single transaction, so they can drift. Harder across regions (see Facebook's "Scaling Memcache at Facebook" paper).
- **Mitigating failures:** a single cache server is a **SPOF** (single point of failure). Use multiple cache servers across data centers and over-provision memory as a buffer.
- **Eviction policy:** what to remove when the cache is full. **LRU** is the most popular; others are **LFU** and **FIFO**.

## 7. Content Delivery Network (CDN)

A CDN is a network of geographically distributed servers that cache **static content** (images, videos, CSS, JS).

**Workflow**

1. User A requests `image.png` from a CDN URL.
2. On a miss, the CDN fetches it from the origin (web server or S3).
3. The origin returns it with an optional **TTL** header.
4. The CDN caches it until the TTL expires and returns it to User A.
5. User B requests the same image and gets it from the cache while the TTL is valid.

**Considerations**

- **Cost:** you pay for data transfer; don't put rarely used assets on the CDN.
- **Cache expiry:** not too long (stale), not too short (repeat origin fetches).
- **CDN fallback:** clients should detect a CDN outage and fetch from the origin.
- **Invalidation:** use the vendor's invalidation API, or **object versioning** (`image.png?v=2`).

After adding cache and CDN: static assets come from the CDN, and the DB load drops.

## 8. Stateless web tier

To scale the web tier horizontally, move **state** (such as session data) out of the web servers into a shared store.

| Stateful | Stateless |
|---|---|
| Server remembers client data between requests | Servers keep no client state |
| Same client must hit the same server (**sticky sessions**) | Any request can go to any server |
| Hard to add/remove servers, hard to handle failures | Simpler, more robust, scalable |

- Shared store options: relational DB, Memcached/Redis, NoSQL (NoSQL is chosen in the book because it scales easily).
- Once the web tier is stateless, **autoscaling** (adding/removing servers based on load) is easy.

## 9. Multiple data centers

For a global audience, run several data centers.

- **geoDNS** routes users to the nearest data center (for example, x% to US-East and (100 - x)% to US-West).
- If one data center fails, route 100% of traffic to the healthy one.

**Challenges**

- **Traffic redirection:** geoDNS or similar tooling.
- **Data synchronization:** replicate data across data centers (Netflix uses asynchronous multi-data-center replication). Otherwise failover may land users where their data does not exist.
- **Test and deployment:** test from different locations and use automated deployment to keep every data center consistent.

## 10. Message queue

A durable, in-memory component that enables **asynchronous communication** and acts as a buffer.

- **Producers/publishers** create messages and publish them to the queue.
- **Consumers/subscribers** read messages and act on them.
- Decoupling: the producer can post when the consumer is down, and the consumer can read when the producer is down.

**Example:** photo processing. Web servers publish jobs (crop, blur, sharpen); workers consume them asynchronously. If the queue grows, add workers; if it is mostly empty, remove workers. Producers and consumers scale independently.

## 11. Logging, metrics, automation

Optional for a small site, essential at scale.

- **Logging:** monitor error logs per server or aggregate them in a central service.
- **Metrics:**
  - Host level: CPU, memory, disk I/O.
  - Aggregated level: performance of the whole DB tier, cache tier, and so on.
  - Business: daily active users, retention, revenue.
- **Automation:** continuous integration (verify every check-in) and automated build, test and deploy.

## 12. Database scaling

### Vertical scaling

Add more CPU/RAM/disk to the DB server (AWS RDS offers up to 24 TB RAM; Stack Overflow ran on a single master in 2013 with 10M+ monthly visitors). Drawbacks: hardware limits, bigger SPOF risk, high cost.

### Horizontal scaling (sharding)

Split a large DB into smaller **shards**. Each shard has the same schema but different data.

- Example hash function: `user_id % 4` picks shard 0 to 3.
- The **sharding (partition) key** is the most important decision. It must distribute data **evenly**.

```python
def get_shard(user_id, num_shards=4):
    return user_id % num_shards
```

**Sharding challenges**

| Problem | Description | Fix |
|---|---|---|
| **Resharding** | A shard is full or data is uneven (shard exhaustion), so the sharding function changes and data moves | **Consistent hashing** (Chapter 5) |
| **Celebrity / hotspot key** | Heavily accessed keys (Katy Perry, Justin Bieber) overload one shard | Dedicated shard per celebrity, possibly partitioned further |
| **Joins and de-normalization** | Cross-shard joins are hard | De-normalize so queries hit a single table |

Also move non-relational workloads to a **NoSQL** store to reduce DB load.

## Final architecture, in order of addition

1. Single server
2. Separate web tier and data tier
3. Load balancer and multiple web servers
4. DB replication (master/slaves)
5. Cache tier
6. CDN for static assets
7. Stateless web tier (session data in a shared store)
8. Multiple data centers with geoDNS
9. Message queue for async work
10. Logging, metrics, automation
11. Sharded database and NoSQL for suitable data

## Summary checklist for interviews

- Keep the web tier **stateless**.
- Build **redundancy at every tier**.
- **Cache** data as much as you can.
- Support **multiple data centers**.
- Host static assets in a **CDN**.
- Scale the data tier by **sharding**.
- **Split tiers** into individual services.
- **Monitor** your system and use **automation** tools.

## Common interview questions

- Why is horizontal scaling preferred over vertical scaling?
- What happens if the master database goes down?
- How does a read-through cache work, and what can go wrong (staleness, SPOF, eviction)?
- Why make the web tier stateless, and what are the drawbacks of sticky sessions?
- How would you choose a sharding key, and what problems does sharding introduce?
- When would you pick NoSQL over SQL?
- How do you invalidate a CDN object before its TTL expires?
- How does geoDNS help, and how do you keep data consistent across data centers?

## Quick-reference terms

- **SPOF:** a component whose failure stops the whole system.
- **TTL:** how long a cached object stays valid.
- **LRU / LFU / FIFO:** cache eviction policies.
- **geoDNS:** DNS that resolves to different IPs based on the user's location.
- **Shard:** one partition of a sharded database.
- **Producer / Consumer:** the publisher and the reader of a message queue.
