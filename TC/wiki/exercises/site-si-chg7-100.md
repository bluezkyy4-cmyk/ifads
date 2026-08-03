# Exercise — CHG 7 Site / SI Calculation: 100 Problems

## Section I: Situation

ภารกิจ:
- ใช้ `CHG 7`
- ให้ `ALT GUN`, `ALT Target`, และ `Range`
- หา `พย. (SI)` เป็น mil

หน่วย:
- `ALT GUN` และ `ALT Target` เป็น meters
- `Range` เป็น meters
- `VI = ALT Target - ALT GUN`
- ชุดนี้มีทั้ง `VI +` และ `VI -`

Formula basis:

```text
VI = ALT Target - ALT GUN
angleSI = (VI / (Range / 1000)) x 1.0186
CAS = abs(angleSI) x CSF
SI = angleSI + CAS
```

Rounding:
- `angleSI` ปัด nearest 0.1 mil
- `CAS` ปัด nearest 0.1 mil
- `SI/พย.` ปัด nearest 1 mil
- ใช้ Round Half to Even

หมายเหตุ:
- ใช้ CHG 7 Table G low-angle exact range row
- Range ในโจทย์เป็น range ที่มีใน Table G โดยตรง ไม่มี interpolation

---

## Section II: Problems

| No. | CHG | ALT GUN (m) | ALT Target (m) | Range (m) |
|---|---:|---:|---:|---:|
| SI-CHG7-001 | CHG 7 | 353 | 408 | 6000 |
| SI-CHG7-002 | CHG 7 | 376 | 276 | 6500 |
| SI-CHG7-003 | CHG 7 | 399 | 528 | 7000 |
| SI-CHG7-004 | CHG 7 | 422 | 240 | 7500 |
| SI-CHG7-005 | CHG 7 | 445 | 648 | 8000 |
| SI-CHG7-006 | CHG 7 | 468 | 436 | 8500 |
| SI-CHG7-007 | CHG 7 | 341 | 386 | 9000 |
| SI-CHG7-008 | CHG 7 | 364 | 250 | 9500 |
| SI-CHG7-009 | CHG 7 | 387 | 506 | 6000 |
| SI-CHG7-010 | CHG 7 | 410 | 214 | 6500 |
| SI-CHG7-011 | CHG 7 | 433 | 626 | 7000 |
| SI-CHG7-012 | CHG 7 | 456 | 410 | 7500 |
| SI-CHG7-013 | CHG 7 | 479 | 514 | 8000 |
| SI-CHG7-014 | CHG 7 | 352 | 224 | 8500 |
| SI-CHG7-015 | CHG 7 | 375 | 484 | 9000 |
| SI-CHG7-016 | CHG 7 | 398 | 188 | 9500 |
| SI-CHG7-017 | CHG 7 | 421 | 604 | 6000 |
| SI-CHG7-018 | CHG 7 | 444 | 384 | 6500 |
| SI-CHG7-019 | CHG 7 | 467 | 492 | 7000 |
| SI-CHG7-020 | CHG 7 | 340 | 198 | 7500 |
| SI-CHG7-021 | CHG 7 | 363 | 462 | 8000 |
| SI-CHG7-022 | CHG 7 | 386 | 162 | 8500 |
| SI-CHG7-023 | CHG 7 | 409 | 582 | 9000 |
| SI-CHG7-024 | CHG 7 | 432 | 358 | 9500 |
| SI-CHG7-025 | CHG 7 | 455 | 702 | 6000 |
| SI-CHG7-026 | CHG 7 | 478 | 322 | 6500 |
| SI-CHG7-027 | CHG 7 | 351 | 440 | 7000 |
| SI-CHG7-028 | CHG 7 | 374 | 136 | 7500 |
| SI-CHG7-029 | CHG 7 | 397 | 560 | 8000 |
| SI-CHG7-030 | CHG 7 | 420 | 332 | 8500 |
| SI-CHG7-031 | CHG 7 | 443 | 680 | 9000 |
| SI-CHG7-032 | CHG 7 | 466 | 296 | 9500 |
| SI-CHG7-033 | CHG 7 | 339 | 418 | 6000 |
| SI-CHG7-034 | CHG 7 | 362 | 342 | 6500 |
| SI-CHG7-035 | CHG 7 | 385 | 538 | 7000 |
| SI-CHG7-036 | CHG 7 | 408 | 306 | 7500 |
| SI-CHG7-037 | CHG 7 | 431 | 658 | 8000 |
| SI-CHG7-038 | CHG 7 | 454 | 270 | 8500 |
| SI-CHG7-039 | CHG 7 | 477 | 546 | 9000 |
| SI-CHG7-040 | CHG 7 | 350 | 316 | 9500 |
| SI-CHG7-041 | CHG 7 | 373 | 516 | 6000 |
| SI-CHG7-042 | CHG 7 | 396 | 280 | 6500 |
| SI-CHG7-043 | CHG 7 | 419 | 636 | 7000 |
| SI-CHG7-044 | CHG 7 | 442 | 244 | 7500 |
| SI-CHG7-045 | CHG 7 | 465 | 524 | 8000 |
| SI-CHG7-046 | CHG 7 | 338 | 290 | 8500 |
| SI-CHG7-047 | CHG 7 | 361 | 494 | 9000 |
| SI-CHG7-048 | CHG 7 | 384 | 254 | 9500 |
| SI-CHG7-049 | CHG 7 | 407 | 614 | 6000 |
| SI-CHG7-050 | CHG 7 | 430 | 218 | 6500 |
| SI-CHG7-051 | CHG 7 | 453 | 502 | 7000 |
| SI-CHG7-052 | CHG 7 | 476 | 414 | 7500 |
| SI-CHG7-053 | CHG 7 | 349 | 472 | 8000 |
| SI-CHG7-054 | CHG 7 | 372 | 228 | 8500 |
| SI-CHG7-055 | CHG 7 | 395 | 592 | 9000 |
| SI-CHG7-056 | CHG 7 | 418 | 192 | 9500 |
| SI-CHG7-057 | CHG 7 | 441 | 480 | 6000 |
| SI-CHG7-058 | CHG 7 | 464 | 388 | 6500 |
| SI-CHG7-059 | CHG 7 | 337 | 450 | 7000 |
| SI-CHG7-060 | CHG 7 | 360 | 202 | 7500 |
| SI-CHG7-061 | CHG 7 | 383 | 570 | 8000 |
| SI-CHG7-062 | CHG 7 | 406 | 166 | 8500 |
| SI-CHG7-063 | CHG 7 | 429 | 458 | 9000 |
| SI-CHG7-064 | CHG 7 | 452 | 362 | 9500 |
| SI-CHG7-065 | CHG 7 | 475 | 578 | 6000 |
| SI-CHG7-066 | CHG 7 | 348 | 176 | 6500 |
| SI-CHG7-067 | CHG 7 | 371 | 548 | 7000 |
| SI-CHG7-068 | CHG 7 | 394 | 372 | 7500 |
| SI-CHG7-069 | CHG 7 | 417 | 436 | 8000 |
| SI-CHG7-070 | CHG 7 | 440 | 336 | 8500 |
| SI-CHG7-071 | CHG 7 | 463 | 556 | 9000 |
| SI-CHG7-072 | CHG 7 | 336 | 150 | 9500 |
| SI-CHG7-073 | CHG 7 | 359 | 526 | 6000 |
| SI-CHG7-074 | CHG 7 | 382 | 346 | 6500 |
| SI-CHG7-075 | CHG 7 | 405 | 646 | 7000 |
| SI-CHG7-076 | CHG 7 | 428 | 310 | 7500 |
| SI-CHG7-077 | CHG 7 | 451 | 534 | 8000 |
| SI-CHG7-078 | CHG 7 | 474 | 274 | 8500 |
| SI-CHG7-079 | CHG 7 | 347 | 504 | 9000 |
| SI-CHG7-080 | CHG 7 | 370 | 320 | 9500 |
| SI-CHG7-081 | CHG 7 | 393 | 624 | 6000 |
| SI-CHG7-082 | CHG 7 | 416 | 284 | 6500 |
| SI-CHG7-083 | CHG 7 | 439 | 512 | 7000 |
| SI-CHG7-084 | CHG 7 | 462 | 248 | 7500 |
| SI-CHG7-085 | CHG 7 | 335 | 482 | 8000 |
| SI-CHG7-086 | CHG 7 | 358 | 294 | 8500 |
| SI-CHG7-087 | CHG 7 | 381 | 602 | 9000 |
| SI-CHG7-088 | CHG 7 | 404 | 258 | 9500 |
| SI-CHG7-089 | CHG 7 | 427 | 490 | 6000 |
| SI-CHG7-090 | CHG 7 | 450 | 222 | 6500 |
| SI-CHG7-091 | CHG 7 | 473 | 610 | 7000 |
| SI-CHG7-092 | CHG 7 | 346 | 268 | 7500 |
| SI-CHG7-093 | CHG 7 | 369 | 580 | 8000 |
| SI-CHG7-094 | CHG 7 | 392 | 232 | 8500 |
| SI-CHG7-095 | CHG 7 | 415 | 468 | 9000 |
| SI-CHG7-096 | CHG 7 | 438 | 196 | 9500 |
| SI-CHG7-097 | CHG 7 | 461 | 588 | 6000 |
| SI-CHG7-098 | CHG 7 | 334 | 242 | 6500 |
| SI-CHG7-099 | CHG 7 | 357 | 558 | 7000 |
| SI-CHG7-100 | CHG 7 | 380 | 206 | 7500 |

---

## ดูเพิ่มเติม / See Also

- [[site-si-chg7-100-answer-key|Answer Key — CHG 7 Site / SI Calculation]]
- [[../TC-3-09.81/ch08-site|Ch.8 Site]]
- [[../TC-3-09.81/ch07-firing-tables|Ch.7 Firing Tables]]
- [[../Agentic/rounding-rule|Rounding Rule]]
