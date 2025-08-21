#!/usr/bin/env node

const chalk = require('chalk');
const figlet = require('figlet');
const inquirer = require('inquirer');
const ora = require('ora');
const boxen = require('boxen');
const Table = require('cli-table3');
const gradient = require('gradient-string');

// Initialize user state
let userState = {
  name: 'Alex',
  pepperBalance: 25,
  currentStreak: 7,
  persona: 'thrill_chaser',
  badges: [
    { name: 'First Date', tier: 'bronze', emoji: '💘' },
    { name: 'Quick Responder', tier: 'silver', emoji: '⚡' },
    { name: 'Conversation Starter', tier: 'gold', emoji: '💬' }
  ],
  following: [],
  unreadMessages: 3,
  sparkScore: 85
};

// Personas
const personas = {
  thrill_chaser: { emoji: '🎢', name: 'Thrill Chaser', color: 'red' },
  focus_flame: { emoji: '🔥', name: 'Focus Flame', color: 'orange' },
  spark_connector: { emoji: '✨', name: 'Spark Connector', color: 'magenta' },
  easy_breezy: { emoji: '🌊', name: 'Easy Breezy', color: 'blue' },
  steady_anchor: { emoji: '⚓', name: 'Steady Anchor', color: 'green' },
  plan_flare: { emoji: '📅', name: 'Plan Flare', color: 'yellow' }
};

// Discovery profiles
const discoveryProfiles = [
  { name: 'Sam', age: 28, persona: 'easy_breezy', bio: 'Beach lover, coffee addict', badges: 3 },
  { name: 'Jordan', age: 25, persona: 'focus_flame', bio: 'Entrepreneur, fitness enthusiast', badges: 5 },
  { name: 'Riley', age: 30, persona: 'spark_connector', bio: 'Social butterfly, foodie', badges: 4 },
  { name: 'Casey', age: 27, persona: 'steady_anchor', bio: 'Nature photographer, hiker', badges: 6 }
];

// Helper functions
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const clearScreen = () => {
  console.clear();
};

const showHeader = () => {
  clearScreen();
  console.log(gradient.rainbow(figlet.textSync('PEPPER', { horizontalLayout: 'full' })));
  console.log(chalk.gray('━'.repeat(80)));
  showPepperBalance();
  console.log(chalk.gray('━'.repeat(80)));
  console.log();
};

const showPepperBalance = () => {
  const balance = chalk.yellow(`🌶️  ${userState.pepperBalance} peppers`);
  const streak = chalk.red(`🔥 ${userState.currentStreak} day streak`);
  console.log(chalk.white(`  ${balance}  |  ${streak}  |  ${chalk.magenta('✨ Spark Score: ' + userState.sparkScore)}`));
};

const showCoachingBubble = async (title, message) => {
  const bubble = boxen(
    chalk.white(title) + '\n\n' + chalk.gray(message),
    {
      padding: 1,
      margin: 1,
      borderStyle: 'round',
      borderColor: 'cyan',
      backgroundColor: '#000080'
    }
  );
  console.log(bubble);
  await sleep(2000);
};

// Main menu
const showMainMenu = async () => {
  showHeader();
  
  const choices = [
    { name: `${chalk.blue('🧭')} Discovery Feed ${userState.unreadMessages > 0 ? chalk.red(`(${userState.unreadMessages} new)`) : ''}`, value: 'discovery' },
    { name: `${chalk.red('💬')} Dates Inbox`, value: 'dates' },
    { name: `${chalk.green('🏊')} Dating Pool`, value: 'pool' },
    { name: `${chalk.magenta('👤')} My Profile`, value: 'profile' },
    { name: `${chalk.yellow('🌶️')} Pepper Store`, value: 'store' },
    { name: chalk.gray('Exit'), value: 'exit' }
  ];

  const { action } = await inquirer.prompt([
    {
      type: 'list',
      name: 'action',
      message: 'Where would you like to go?',
      choices
    }
  ]);

  return action;
};

// Discovery Feed
const showDiscoveryFeed = async () => {
  showHeader();
  console.log(chalk.bold.blue('🧭 DISCOVERY FEED\n'));

  // First time coaching
  if (!userState.hasSeenDiscoveryCoaching) {
    await showCoachingBubble(
      '✨ Welcome to Discovery!',
      'Swipe through profiles and build your dating pool by following people you\'re interested in.'
    );
    userState.hasSeenDiscoveryCoaching = true;
  }

  for (const profile of discoveryProfiles) {
    console.log(boxen(
      `${chalk.bold(profile.name)}, ${profile.age} ${personas[profile.persona].emoji}\n` +
      `${chalk.gray(profile.bio)}\n` +
      `${chalk.yellow('🏆 ' + profile.badges + ' badges')}`,
      {
        padding: 1,
        borderColor: 'white',
        borderStyle: 'round'
      }
    ));

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'What would you like to do?',
        choices: [
          { name: chalk.green('💚 Enter Pool (Follow)'), value: 'follow' },
          { name: chalk.yellow('🌶️  Spice Up (1 pepper)'), value: 'spice' },
          { name: chalk.gray('Skip →'), value: 'skip' }
        ]
      }
    ]);

    if (action === 'follow') {
      const spinner = ora('Following...').start();
      await sleep(1000);
      spinner.succeed(chalk.green(`Added ${profile.name} to your dating pool!`));
      userState.following.push(profile.name);
      await sleep(1500);
    } else if (action === 'spice') {
      await sendSpiceMessage(profile);
    }

    clearScreen();
    showHeader();
  }

  console.log(chalk.gray('\nNo more profiles to show right now!'));
  await inquirer.prompt([{ type: 'input', name: 'continue', message: 'Press Enter to continue...' }]);
};

// Send Spice Message
const sendSpiceMessage = async (profile) => {
  if (userState.pepperBalance < 1) {
    console.log(chalk.red('\n❌ Not enough peppers! You need at least 1 pepper.'));
    await sleep(2000);
    return;
  }

  const { message } = await inquirer.prompt([
    {
      type: 'input',
      name: 'message',
      message: `Write a spicy message to ${profile.name} (140 chars):`,
      validate: (input) => input.length <= 140 || 'Message too long!'
    }
  ]);

  const spinner = ora('Sending spice message...').start();
  await sleep(1500);
  
  userState.pepperBalance -= 1;
  spinner.succeed(chalk.green(`🌶️  Spice message sent to ${profile.name}!`));
  console.log(chalk.gray('If they don\'t respond in 72 hours, you\'ll get your pepper back.'));
  
  await sleep(2000);
};

// Dates Inbox
const showDatesInbox = async () => {
  showHeader();
  console.log(chalk.bold.red('💬 DATES INBOX\n'));

  const chats = [
    { name: 'Morgan', streak: 14, lastMsg: 'Haha that\'s hilarious!', unread: true, time: '2m' },
    { name: 'Blake', streak: 7, lastMsg: 'Want to grab coffee?', unread: true, time: '1h' },
    { name: 'Avery', streak: 3, lastMsg: 'You: Sounds good!', unread: false, time: '3h' },
    { name: 'Drew', streak: 0, lastMsg: 'Nice meeting you!', unread: false, time: '2d', cooled: 21 }
  ];

  const table = new Table({
    head: ['', 'Name', 'Streak', 'Last Message', 'Time'],
    style: { head: ['cyan'] }
  });

  chats.forEach(chat => {
    const streak = chat.streak > 0 
      ? chalk.red(`🔥 ${chat.streak}`)
      : chalk.gray(`❄️  ${chat.cooled || 0}`);
    
    const name = chat.unread ? chalk.bold.white(chat.name) : chalk.gray(chat.name);
    const msg = chat.unread ? chalk.white(chat.lastMsg) : chalk.gray(chat.lastMsg);
    const indicator = chat.unread ? chalk.green('●') : ' ';

    table.push([indicator, name, streak, msg, chalk.gray(chat.time)]);
  });

  console.log(table.toString());

  const { action } = await inquirer.prompt([
    {
      type: 'list',
      name: 'action',
      message: 'Select a chat or action:',
      choices: [
        ...chats.map(c => ({ name: c.name, value: `chat_${c.name}` })),
        { name: chalk.gray('← Back'), value: 'back' }
      ]
    }
  ]);

  if (action.startsWith('chat_')) {
    console.log(chalk.gray(`\nOpening chat with ${action.split('_')[1]}...`));
    await sleep(1500);
  }
};

// Dating Pool
const showDatingPool = async () => {
  showHeader();
  console.log(chalk.bold.green('🏊 DATING POOL\n'));

  if (userState.following.length === 0) {
    console.log(boxen(
      chalk.gray('Your dating pool is empty!\n\n') +
      'Follow people in Discovery to see their posts here.',
      { padding: 1, borderColor: 'gray' }
    ));
  } else {
    const posts = [
      { 
        user: userState.following[0], 
        content: 'Just tried the new coffee place downtown ☕', 
        likes: 12, 
        comments: 3 
      },
      { 
        user: userState.following[0], 
        content: 'Perfect weather for a hike today! 🏔️', 
        likes: 24, 
        comments: 7 
      }
    ];

    for (const post of posts) {
      console.log(boxen(
        `${chalk.bold(post.user)}\n` +
        `${post.content}\n\n` +
        chalk.gray(`❤️  ${post.likes} likes  💬 ${post.comments} comments`),
        { padding: 1, borderColor: 'white' }
      ));

      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'Actions:',
          choices: [
            { name: chalk.red('❤️  Like'), value: 'like' },
            { name: chalk.blue('💬 Comment'), value: 'comment' },
            { name: chalk.gray('Next →'), value: 'next' }
          ]
        }
      ]);

      if (action === 'like') {
        console.log(chalk.red('❤️  Liked!'));
        await sleep(1000);
      }
    }
  }

  await inquirer.prompt([{ type: 'input', name: 'continue', message: 'Press Enter to continue...' }]);
};

// Profile & Avatar Drawer
const showProfile = async () => {
  showHeader();
  console.log(chalk.bold.magenta('👤 MY PROFILE\n'));

  // Spark Journey
  console.log(chalk.bold('✨ Spark Journey'));
  console.log(boxen(
    `Current Persona: ${personas[userState.persona].emoji} ${personas[userState.persona].name}\n` +
    `Spark Score: ${userState.sparkScore}/100\n` +
    `Dating Since: 30 days ago`,
    { padding: 1, borderColor: 'magenta' }
  ));

  // Badges
  console.log(chalk.bold('\n🏆 My Badges'));
  const badgeTable = new Table({
    head: ['Badge', 'Tier', 'Name'],
    style: { head: ['yellow'] }
  });

  userState.badges.forEach(badge => {
    const tierColor = badge.tier === 'gold' ? chalk.yellow : 
                     badge.tier === 'silver' ? chalk.gray : 
                     chalk.rgb(205, 127, 50); // bronze
    badgeTable.push([badge.emoji, tierColor(badge.tier), badge.name]);
  });

  console.log(badgeTable.toString());

  // Stats
  console.log(chalk.bold('\n📊 Stats'));
  const statsTable = new Table();
  statsTable.push(
    { 'Total Matches': 47 },
    { 'Total Dates': 12 },
    { 'Response Time': '2.5h avg' },
    { 'Current Streak': `${userState.currentStreak} days` }
  );
  console.log(statsTable.toString());

  await inquirer.prompt([{ type: 'input', name: 'continue', message: 'Press Enter to continue...' }]);
};

// Pepper Store
const showPepperStore = async () => {
  showHeader();
  console.log(chalk.bold.yellow('🌶️  PEPPER STORE\n'));

  console.log(boxen(
    `Current Balance: ${chalk.yellow(userState.pepperBalance + ' peppers')}`,
    { padding: 1, borderColor: 'yellow' }
  ));

  const packages = [
    { name: 'Starter Pack', peppers: 10, price: '$2.99' },
    { name: 'Spicy Bundle', peppers: 50, price: '$9.99' },
    { name: 'Fire Sale', peppers: 100, price: '$16.99' },
    { name: 'Inferno Pack', peppers: 500, price: '$69.99' }
  ];

  const table = new Table({
    head: ['Package', 'Peppers', 'Price'],
    style: { head: ['yellow'] }
  });

  packages.forEach(pkg => {
    table.push([pkg.name, `🌶️  ${pkg.peppers}`, chalk.green(pkg.price)]);
  });

  console.log(table.toString());

  console.log(chalk.gray('\n💡 Tip: Complete daily tasks to earn free peppers!'));

  await inquirer.prompt([{ type: 'input', name: 'continue', message: 'Press Enter to continue...' }]);
};

// Badge Animation Simulation
const showBadgeAnimation = async () => {
  clearScreen();
  const frames = ['⭐', '🌟', '✨', '💫', '⭐'];
  
  for (let i = 0; i < 3; i++) {
    for (const frame of frames) {
      clearScreen();
      console.log('\n\n\n\n\n');
      console.log(chalk.yellow.bold(`                    ${frame}`));
      console.log('\n\n\n\n\n');
      await sleep(100);
    }
  }

  clearScreen();
  console.log(gradient.rainbow(figlet.textSync('NEW BADGE!', { font: 'Small' })));
  console.log('\n');
  console.log(chalk.bold.yellow('            🏆 Profile Pro - Gold Tier'));
  console.log(chalk.gray('\n        You\'ve completed your profile 100%!'));
  await sleep(3000);

  userState.badges.push({ name: 'Profile Pro', tier: 'gold', emoji: '🏆' });
};

// Main app loop
const runApp = async () => {
  console.log(chalk.bold.green('\n🌶️  Welcome to Pepper Dating App Demo!\n'));
  await sleep(1500);

  // Simulate new user experience
  await showCoachingBubble(
    '👋 Welcome to Pepper!',
    'Your dating journey starts here. Earn peppers, build streaks, and make meaningful connections!'
  );

  while (true) {
    const action = await showMainMenu();

    switch (action) {
      case 'discovery':
        await showDiscoveryFeed();
        break;
      case 'dates':
        await showDatesInbox();
        break;
      case 'pool':
        await showDatingPool();
        break;
      case 'profile':
        await showProfile();
        // Simulate badge earn
        if (Math.random() > 0.7) {
          await showBadgeAnimation();
        }
        break;
      case 'store':
        await showPepperStore();
        break;
      case 'exit':
        clearScreen();
        console.log(gradient.rainbow('\nThanks for using Pepper! 🌶️\n'));
        process.exit(0);
    }
  }
};

// Start the app
runApp().catch(console.error);