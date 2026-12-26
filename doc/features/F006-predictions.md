# F006 · Predictions and standings

Baseline `5adfbf8`. Accept a single pick per user and over under the match lock. Compute settlements from the immutable closing delivery, including void overs. Test lock races, scoring boundaries, replay safety, room delivery and the fan UI.

## Results

Both builds passed. All 14 backend and two frontend tests passed. Covered 0/5/6/10/11, all nine point combinations, duplicate requests, wide and no-ball locking, old game reads, two void picks and a failed dispatch followed by a retry. Full browser integration follows in the UX pass.
