---
title: "Back-of-the-Envelope Estimation"
description: "Powers of two, latency numbers, availability nines and a worked QPS and storage estimate: the quick math needed in system design interviews."
category: "System Design"
slug: "back-of-the-envelope-estimation"
date: "2026-12-15"
readTime: "6 min read"
featured: false
---

# Back-of-the-Envelope Estimation

Interviewers sometimes ask you to estimate capacity or performance needs. Jeff Dean (Google) describes these estimates as a mix of thought experiments and common performance numbers that give a good feel for which designs will meet your requirements.

**The process matters more than the final number.** To do it well, know three basics: powers of two, latency numbers, and availability numbers.

## Power of two

Large data volumes still boil down to simple units.

- A **byte** is 8 bits.
- An **ASCII character** uses 1 byte.

| Power | Approximate value | Full name | Short name |
|---|---|---|---|
| 2^10 | 1 thousand | 1 Kilobyte | 1 KB |
| 2^20 | 1 million | 1 Megabyte | 1 MB |
| 2^30 | 1 billion | 1 Gigabyte | 1 GB |
| 2^40 | 1 trillion | 1 Terabyte | 1 TB |
| 2^50 | 1 quadrillion | 1 Petabyte | 1 PB |

## Latency numbers every programmer should know

These are Jeff Dean's 2010 numbers. Some are outdated because hardware got faster, but the relative scale is still useful.

**Units:** 1 ns = 10^-9 s, 1 µs = 10^-6 s = 1,000 ns, 1 ms = 10^-3 s = 1,000 µs = 1,000,000 ns.

| Operation | Time |
|---|---|
| L1 cache reference | 0.5 ns |
| Branch mispredict | 5 ns |
| L2 cache reference | 7 ns |
| Mutex lock/unlock | 100 ns |
| Main memory reference | 100 ns |
| Compress 1 KB with Zippy | 10 µs |
| Send 2 KB over a 1 Gbps network | 20 µs |
| Read 1 MB sequentially from memory | 250 µs |
| Round trip within the same data center | 500 µs |
| Disk seek | 10 ms |
| Read 1 MB sequentially from the network | 10 ms |
| Read 1 MB sequentially from disk | 30 ms |
| Send a packet CA → Netherlands → CA | 150 ms |

**Takeaways**

- Memory is fast, disk is slow.
- Avoid disk seeks if possible.
- Simple compression algorithms are fast.
- Compress data before sending it over the internet if possible.
- Data centers are often in different regions, and sending data between them takes time.

## Availability numbers

**High availability** is the ability of a system to stay continuously operational for a desirably long time. It is measured as a percentage: 100% means zero downtime, and most services fall between 99% and 100%.

An **SLA (service level agreement)** is a formal agreement between the provider and the customer that defines the uptime the service will deliver. Amazon, Google and Microsoft set their cloud SLAs at **99.9% or above**. Uptime is measured in **nines**: more nines means less downtime.

| Availability | Downtime per day | Per week | Per month | Per year |
|---|---|---|---|---|
| 99% | 14.4 min | 1.68 hours | 7.31 hours | 3.65 days |
| 99.9% | 1.44 min | 10.08 min | 43.8 min | 8.77 hours |
| 99.99% | 8.64 s | 1.01 min | 4.38 min | 52.6 min |
| 99.999% | 864 ms | 6.05 s | 26.3 s | 5.26 min |
| 99.9999% | 86.4 ms | 604.8 ms | 2.63 s | 31.56 s |

## Worked example: estimate Twitter QPS and storage

The numbers are for the exercise only, not real Twitter data.

**Assumptions**

- 300 million monthly active users (MAU).
- 50% of users are active daily.
- Each user posts 2 tweets per day on average.
- 10% of tweets contain media.
- Data is stored for 5 years.

**QPS estimate**

- DAU = 300 million × 50% = **150 million**
- Tweets QPS = 150 million × 2 tweets / 24 hours / 3600 seconds ≈ **3,500**
- Peak QPS = 2 × QPS ≈ **7,000**

**Storage estimate (media only)**

Average tweet size:

- `tweet_id`: 64 bytes
- `text`: 140 bytes
- `media`: 1 MB

Calculation:

- Media storage = 150 million × 2 × 10% × 1 MB = **30 TB per day**
- 5-year media storage = 30 TB × 365 × 5 ≈ **55 PB**

```python
dau = 300_000_000 * 0.5            # 150M
qps = dau * 2 / (24 * 3600)        # ~3,500
peak_qps = qps * 2                 # ~7,000

media_per_day_tb = dau * 2 * 0.10 * 1 / 1_000_000   # 30 TB (1 MB each)
five_year_pb = media_per_day_tb * 365 * 5 / 1000    # ~55 PB
```

## Handy shortcuts

- 1 day = 86,400 seconds, so round it to about 10^5 seconds.
- Peak QPS is often assumed to be about 2× average QPS (the chapter uses this).
- Convert units step by step: 1 million × 1 MB = 1 TB.

## Interview tips

- **Round and approximate.** Precision is not expected. Turn "99987 / 9.1" into "100,000 / 10".
- **Write down your assumptions** so you can refer back to them.
- **Label your units.** Write "5 MB", not "5".
- **Practice the common estimates:** QPS, peak QPS, storage, cache size, number of servers.

## Common interview questions

- Estimate the QPS and peak QPS for a service with X million daily users.
- How much storage does the system need over 5 years?
- How many servers do you need to handle peak traffic?
- What does 99.99% availability allow in downtime per year?
- Why is memory preferred over disk for hot data?

## Quick-reference terms

- **QPS:** queries per second.
- **DAU / MAU:** daily / monthly active users.
- **SLA:** the uptime agreement between provider and customer.
- **Nines:** a shorthand for availability (99.9% = "three nines").
- **Peak QPS:** the highest expected query rate, often about 2× the average.
