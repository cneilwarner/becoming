# Readings library: semester import (for Claude)

Once a semester Neil gives Claude all of a course's PDFs. Claude fills in the library through
`/api/ingest/readings` (same `Authorization: Bearer <INGEST_TOKEN>` as the Granola sync). There is no upload page.

1. **List the reading tasks**: `GET /api/ingest/readings` returns `tasks` (syllabus reading to-dos with `itemId`,
   title, due date, course, and any linked reading) and `readings` (everything already stored).
   `blobConfigured: false` means the Vercel Blob store isn't connected yet, so PDFs can't be stored.
2. **Match each PDF to a task.** Unmatched files: ask Neil in one short list. Skip optional readings.
3. **Send the details**: `POST /api/ingest/readings`
   ```json
   {"readings":[{"key":"stirman-pennebaker-2001","itemId":"<from step 1>","title":"Word use in the poetry of suicidal and nonsuicidal poets",
     "authors":"Stirman & Pennebaker","year":2001,"course":"PSYC 1450","pages":5,
     "abstract":"3 to 5 plain sentences: question, method, finding.",
     "star":{"theme":"Self vs. how others see us","reason":"One sentence linking it to his interests."}}]}
   ```
   `key` is lowercase-with-dashes and stable; re-sending the same key updates it. Omit `star` for readings that
   don't clearly match Neil's research interests (see project memory `neil-research-interests`); `"star": null` clears one.
   Star sparingly: a star means "worth a deep read".
4. **Upload each PDF**: `PUT /api/ingest/readings/pdf?key=<key>&part=0&of=1`, body = raw PDF bytes,
   `Content-Type: application/pdf`. Files over 4 MB: split into 4 MB pieces (`split -b 4m`) and send
   `part=0..of-1` in order. Part 0 replaces any earlier PDF.
5. `DELETE /api/ingest/readings?key=<key>` removes a reading and its PDF.

Neil opens a reading from the star / "Open" link on its Week card, or from Readings in the sidebar.
PDFs are kept in a **private** Vercel Blob store (token: BLOB_READ_WRITE_TOKEN, or any <PREFIX>_READ_WRITE_TOKEN) and streamed only to the signed-in owner. After connecting a store, the app needs a redeploy to see the token.
