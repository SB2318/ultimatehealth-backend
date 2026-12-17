const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-secret';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret';
process.env.NODE_ENV = 'test';

let mongoServer;

// Mock the database connection in server.js so it doesn't connect to the real DB
jest.mock('../config/database', () => ({
  dbConnect: jest.fn()
}));

// Mock Firebase so CI doesn't require gitignored firebase-admin-sdk.json
jest.mock('../config/firebase', () => ({}));

// Mock Redis so tests don't hang waiting for a local Redis server
jest.mock('../config/redis', () => ({
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue('OK'),
  setex: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  keys: jest.fn().mockResolvedValue([]),
  on: jest.fn(),
  quit: jest.fn().mockResolvedValue('OK'),
  disconnect: jest.fn()
}));

// Mock puppeteer to avoid ESM/CommonJS issues in Jest
jest.mock('puppeteer', () => ({
  launch: jest.fn()
}));

// Mock socket.io to avoid open handles and port conflicts
jest.mock('socket.io', () => {
    return {
        Server: jest.fn().mockImplementation(() => {
            return {
                on: jest.fn(),
                emit: jest.fn(),
            };
        })
    };
});

// Mock kafka to avoid connection attempts
jest.mock('kafkajs', () => {
    return {
        Kafka: jest.fn().mockImplementation(() => ({
            producer: jest.fn().mockImplementation(() => ({
                connect: jest.fn(),
                send: jest.fn(),
                disconnect: jest.fn(),
            })),
            consumer: jest.fn().mockImplementation(() => ({
                connect: jest.fn(),
                subscribe: jest.fn(),
                run: jest.fn(),
                disconnect: jest.fn(),
            }))
        }))
    };
});

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: {
      version: process.env.MONGOMS_VERSION || '7.0.14'
    }
  });
  const mongoUri = mongoServer.getUri();
  
  process.env.JWT_ACCESS_SECRET = 'test-secret';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
  process.env.NODE_ENV = 'test';

  await mongoose.connect(mongoUri);
}, 120000); // increased timeout for MongoMemoryServer binary download/startup in CI

afterAll(async () => {
  if (mongoose.connection) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
}, 30000); // increased timeout for MongoMemoryServer teardown

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    const collection = collections[key];
    await collection.deleteMany();
  }
}, 15000); // increased timeout for collection cleanup
