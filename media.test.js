// node media.test.js — checks the song filter and the artist/song guesses
const assert = require('assert');
const { looksLikeSong, trackCandidates, parsePlayerctlMeta } = require('./media');

// songs
assert(looksLikeSong({ app: 'com.spotify.client', title: 'BbY WOW', artist: 'KAROL G', duration: 225 }));
assert(looksLikeSong({ app: 'Chrome', title: 'Arijit Singh - Kesariya (Official Video)', artist: 'Sony Music India', duration: 270 }));
assert(looksLikeSong({ app: 'com.google.Chrome', title: 'Good News', artist: 'Mac Miller', duration: 342 }));
// not songs
assert(!looksLikeSong(null));
assert(!looksLikeSong({ app: 'Chrome', title: 'Inception', artist: '', duration: 8880 }), 'film');
assert(!looksLikeSong({ app: 'MSEdge', title: 'Stranger Things', artist: 'Netflix', duration: 3100 }), 'episode length');
assert(!looksLikeSong({ app: 'Chrome', title: 'Dune: Part Two | Official Trailer', artist: 'Warner Bros.', duration: 180 }), 'trailer');
assert(!looksLikeSong({ app: 'Chrome', title: 'The Office S03E04 clip', artist: 'NBC', duration: 200 }), 'show clip');
assert(!looksLikeSong({ app: 'Chrome', title: 'Some show', artist: '', duration: 0 }), 'no artist');
assert(!looksLikeSong({ app: 'Spotify.exe', title: 'Advertisement', artist: 'Spotify', duration: 15 }), 'ad');

// guesses
assert.deepStrictEqual(trackCandidates({ app: 'com.spotify.client', title: 'Song - Remastered 2011', artist: 'Band' }),
  [{ name: 'Song - Remastered 2011', artist: 'Band' }]);
assert.deepStrictEqual(trackCandidates({ app: 'Chrome', title: '(2) Arijit Singh - Kesariya | Brahmastra', artist: 'Sony Music India' }),
  [{ artist: 'Arijit Singh', name: 'Kesariya' }, { artist: 'Sony Music India', name: 'Arijit Singh - Kesariya' }]);
assert.deepStrictEqual(trackCandidates({ app: 'Chrome', title: 'Blinding Lights', artist: 'The Weeknd - Topic' }),
  [{ artist: 'The Weeknd', name: 'Blinding Lights' }]);
assert.deepStrictEqual(trackCandidates({ app: 'Chrome', title: 'Hello', artist: 'AdeleVEVO' }),
  [{ artist: 'Adele', name: 'Hello' }]);
assert.deepStrictEqual(trackCandidates({ app: 'com.google.Chrome', title: 'Arijit Singh - Kesariya - YouTube', artist: '' }),
  [{ artist: 'Arijit Singh', name: 'Kesariya' }]);
assert.deepStrictEqual(trackCandidates({ app: 'com.apple.Safari', title: 'A Unique Song | YouTube', artist: '' }),
  [{ artist: '', name: 'A Unique Song' }]);
// Linux playerctl metadata parsing
assert.deepStrictEqual(parsePlayerctlMeta('spotify\tPlaying\t81234000\t225000000\tKesariya\tArijit Singh\thttps://i.scdn.co/image/abc'),
  { playerName: 'spotify', status: 'Playing', positionUs: 81234000, lengthUs: 225000000, title: 'Kesariya', artist: 'Arijit Singh', artUrl: 'https://i.scdn.co/image/abc' });
// paused browser tab with a " - " title
assert.deepStrictEqual(parsePlayerctlMeta('firefox\tPaused\t0\t342000000\tGood News\tMac Miller\tfile:///tmp/cover.png'),
  { playerName: 'firefox', status: 'Paused', positionUs: 0, lengthUs: 342000000, title: 'Good News', artist: 'Mac Miller', artUrl: 'file:///tmp/cover.png' });
// missing artist/artwork and no duration
assert.deepStrictEqual(parsePlayerctlMeta('chromium\tPlaying\t5000000\t\tSome Title\t\t'),
  { playerName: 'chromium', status: 'Playing', positionUs: 5000000, lengthUs: 0, title: 'Some Title', artist: '', artUrl: '' });
// no title -> nothing to show
assert.strictEqual(parsePlayerctlMeta('vlc\tStopped\t0\t0\t\t\t'), null);
assert.strictEqual(parsePlayerctlMeta(''), null);
console.log('media ok');
