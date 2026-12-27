# B007 · Test shutdown raced the database

A passing push browser check logged repeated attempts to poll after the fixture database closed. Hub tests sometimes printed reconciliation failures on teardown. Reproduce by keeping a local socket open and starting the scheduler on `fixture(t)` until the test returns.

Node registered the database teardown before the server and worker teardown. Slow schema cleanup left those timers running against an ended pool. The fixture now accepts synchronous cleanup callbacks and runs them in reverse registration order before ending the pool. The scheduler in the one-off browser check was external to the application. Production already stops workers before ending its pool.

Native and isolated Docker runs both passed all 29 backend tests after the change, without reconciliation or pool shutdown warnings. The temporary test process and schema were closed.
