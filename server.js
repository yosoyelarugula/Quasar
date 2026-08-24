const fastify = require('fastify')({ logger: true });
const path = require('path');
const fs = require('fs');

// Register plugins
fastify.register(require('@fastify/static'), {
  root: path.join(__dirname, 'games/games'),
  prefix: '/play/',
  decorateReply: false
});

fastify.register(require('@fastify/static'), {
  root: path.join(__dirname, 'games/assets'),
  prefix: '/assets/',
  decorateReply: false
});

fastify.register(require('@fastify/static'), {
  root: path.join(__dirname, 'public'),
  prefix: '/public/',
  decorateReply: false
});

fastify.register(require('@fastify/view'), {
  engine: {
    ejs: require('ejs')
  },
  root: path.join(__dirname, 'views')
});

// Helper to get games list
async function getGames() {
  const gamesDir = path.join(__dirname, 'games/games');
  const assetsDir = path.join(__dirname, 'games/assets');
  
  const folders = fs.readdirSync(gamesDir).filter(f => fs.statSync(path.join(gamesDir, f)).isDirectory());
  const assetFiles = fs.readdirSync(assetsDir);

  return folders.map(folder => {
    // Try to find a matching thumbnail in assets
    let thumbnail = assetFiles.find(a => a.toLowerCase().startsWith(folder.toLowerCase().replace(/\s+/g, '')));
    
    if (thumbnail) {
      return {
        id: folder,
        name: folder.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        thumbnail: `/assets/${thumbnail}`
      };
    }

    // Fallback: check if the folder itself has a thumbnail
    const gamePath = path.join(gamesDir, folder);
    const internalFiles = fs.readdirSync(gamePath);
    
    // Look for files with "thumb", "logo", "icon", "splash" or the folder name itself
    const preferredKeywords = ['thumb', 'logo', 'icon', 'splash', folder.toLowerCase().replace(/\s+/g, '')];
    let bestMatch = internalFiles.find(f => {
      const lowerF = f.toLowerCase();
      return (lowerF.endsWith('.png') || lowerF.endsWith('.jpg') || lowerF.endsWith('.jpeg')) && 
             preferredKeywords.some(kw => lowerF.includes(kw));
    });

    // Final fallback: any image
    if (!bestMatch) {
      bestMatch = internalFiles.find(f => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg'));
    }

    return {
      id: folder,
      name: folder.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      thumbnail: bestMatch ? `/play/${folder}/${bestMatch}` : `https://core-normal.traeapi.us/api/ide/v1/text_to_image?prompt=${encodeURIComponent(folder + ' game thumbnail modern')}&image_size=square`
    };
  });
}

// Routes
fastify.get('/', async (request, reply) => {
  const games = await getGames();
  // Shuffle and limit to 8 games
  const shuffledGames = games
    .sort(() => 0.5 - Math.random())
    .slice(0, 8);
    
  return reply.view('index.ejs', { games: shuffledGames });
});

fastify.get('/games', async (request, reply) => {
  const games = await getGames();
  return reply.view('games.ejs', { games });
});

fastify.get('/game/:id', async (request, reply) => {
  const { id } = request.params;
  const games = await getGames();
  const game = games.find(g => g.id === id);
  
  if (!game) {
    return reply.status(404).send('Game not found');
  }

  // Check for index.html or similar
  const gamePath = path.join(__dirname, 'games/games', id);
  const files = fs.readdirSync(gamePath);
  const indexFile = files.find(f => f.toLowerCase() === 'index.html' || f.toLowerCase() === id.toLowerCase() + '.html' || f.toLowerCase() === 'game.html');

  if (!indexFile) {
    return reply.status(404).send('Game entry point not found');
  }

  return reply.view('player.ejs', { 
    game,
    gameUrl: `/play/${id}/${indexFile}`
  });
});

// Run the server
const start = async () => {
  try {
    await fastify.listen({ port: 3000, host: '0.0.0.0' });
    console.log(`Server listening on ${fastify.server.address().port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};
start();
