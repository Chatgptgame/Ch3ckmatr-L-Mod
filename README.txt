Ch3ckmatr Mod - Lichess analysis edition

About the project

This is a modified version of the original Ch3ckmatr script, created by Skyly303
(https://github.com/Skyly303/Ch3ckmatr). The original code was used as the foundation and
modified for Lichess. All credit for the original implementation belongs to the original creator.

This is an unofficial community modification. It is not affiliated with, endorsed by, or
officially connected to Lichess, Chess.com or the original developer.

Purpose and restrictions

The tool is for POST-GAME ANALYSIS: reviewing completed games, studying positions and working
through Lichess Studies. It is not for use during live games, rated games or tournaments, and the
bookmarklet refuses to run on live-game, tournament, puzzle and playing pages. It only runs on
  - /analysis            (free analysis board)
  - /study/...           (studies)
  - the "Analysis board" of a completed game (/{gameId}/white or /{gameId}/black)
Do not remove these checks. Using engine help in a live game breaks Lichess's rules.

What it does

- Reads the position on the Lichess analysis board automatically (pieces, orientation, last move).
- Builds a validated FEN (side to move, castling rights, en passant) and sends it to Stockfish 19.
- Shows the evaluation, the best move and the top 3 candidate moves.
- Draws the three moves as arrows on the board (green = best, yellow = second, red = third).
- Re-analyzes automatically when you step through moves or change the position.
- Settings: search depth, opening book, auto-analyze switch, side-to-move override, Ctrl+E to hide.

Files

  index.html               Bookmarklet page (drag the red button to your bookmarks bar)
  helper.html              Helper window / panel: runs Stockfish and shows the results
  bookmarklet.source.js    Readable copy of the bookmarklet code (generated from index.html)
  engine/stockfish-19-lite-single.js
  engine/stockfish-19-lite-single.wasm     <- needed, must have the same base name as the .js file

Setup

1. Host the files on an https:// address (for example GitHub Pages). file:// does not work.
2. Put stockfish-19-lite-single.js AND stockfish-19-lite-single.wasm in an "engine" folder next to
   helper.html (the helper also falls back to the same folder as helper.html).
3. Open index.html from your host and drag the red button to the bookmarks bar.
4. Open a Lichess analysis board, study or completed-game analysis and click the bookmark.
   Allow pop-ups for lichess.org if the browser asks.
5. In the helper, tick the confirmation box once ("analysis only").

Connection notes

Lichess pages use strict browser security headers. The bookmarklet first tries a floating panel;
if the browser refuses to embed it, it opens the helper as a pop-up and performs a handshake
(the helper announces itself, the bookmarklet answers with the current position). If the browser
cuts the link between the Lichess tab and the pop-up, the bookmarklet shows a notice with a
"snapshot" button that opens the helper with the current position (no live updates).

Accuracy and disclaimer

Stockfish is very strong but the result depends on position, depth and device. Nothing here
guarantees a result. Provided as is, for educational and analysis purposes.

License

Stockfish.js is GPLv3 (see Copying.txt). Keep the license file with any distribution.
