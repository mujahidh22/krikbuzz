# B004 · Long innings could lose earlier scorecard facts

While adding the detailed scorecard, review found a fixed 80-delivery display window could drop an early wide or no-ball in the current game. The official team total would still be correct while the individual rows omitted earlier attempts.

The server now starts the snapshot at the earlier of the usual history window and the start of the current game with its previous finish. The browser retains the same range. A PostgreSQL test verified 81 consecutive wides, 81 retained attempts and 81 runs. The normal short game and rollover tests still pass.
