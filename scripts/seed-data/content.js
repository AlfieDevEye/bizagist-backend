const categories = [
  { name: 'Football', slug: 'football', description: 'The game, its rules, its business, and the arguments that make every touchline loud.', group: 'sport' },
  { name: 'Basketball', slug: 'basketball', description: 'A clear look at the skills, roles, and ideas behind the game.', group: 'sport' },
  { name: 'Boxing and MMA', slug: 'boxing-and-mma', description: 'Combat sports explained with respect for the craft and the rules.', group: 'sport' },
  { name: 'Athletics', slug: 'athletics', description: 'Track and field technique, tactics, and the details behind the stopwatch.', group: 'sport' },
  { name: 'Tennis', slug: 'tennis', description: 'Scoring, strategy, and the small decisions that shape a rally.', group: 'sport' },
  { name: 'Formula 1', slug: 'formula-1', description: 'Race craft, engineering, and the moving parts of a Grand Prix weekend.', group: 'sport' },
  { name: 'Business', slug: 'business', description: 'Money and markets in plain language, with the Nigerian reader in mind.', group: 'general' },
  { name: 'Entertainment', slug: 'entertainment', description: 'How stories and screen culture move from idea to audience.', group: 'general' },
];

const articles = [
  {
    title: 'How the NPFL transfer window actually works', category: 'football', daysAgo: 3,
    tags: ['npfl', 'transfers', 'football'], featured: false,
    excerpt: 'A transfer is paperwork, eligibility, and timing as much as a handshake.',
    content: `## A deal is more than an announcement

Transfer season can make every club statement sound like the final whistle. It is not. A player moving between teams has to satisfy the rules of the competition and the football authorities that register the move. The window is the period in which those registrations can normally be made, but exact dates and procedures can change. Check the league's current regulations before treating an old guide as today’s rulebook.

The practical steps are familiar across professional football. Clubs agree terms with one another when a player is under contract, or discuss terms with the player when the rules allow it. The player and new club settle employment terms. Then the receiving club submits the required registration information through the relevant system and within the applicable deadline.

## What gets checked

Registration is where a rumour becomes a footballing fact. The paperwork can include identity and contract details, clearance from a previous club, and confirmation that the player is eligible for the competition. The exact documents depend on the move and the rules in force. An agreement announced publicly may still need a final registration step.

For a move across national associations, an international transfer process can apply. That process exists to coordinate the release and registration of players between associations. A domestic move can follow a different route. Either way, a club cannot skip eligibility checks because a social media graphic has already been designed.

## Why timing gets tense

Windows give clubs a shared deadline. A club may complete its side of a deal before the cutoff, while another required step remains outstanding. Regulations determine whether the submission counts as timely; supporters should avoid assuming that a late-night announcement alone settles the question.

Keep an eye on three things: the official club confirmation, the competition's registration rules, and whether the player is cleared to take part. These are separate questions. A transfer can be agreed, registered, and still subject to competition-specific eligibility rules.

That is the less glamorous machinery behind the headline. The window is not simply a shopping period. It is a controlled process for contracts, permissions, and records, and its dates and details can change from season to season.

## Separate a deal from eligibility

Imagine two clubs agree that a player can move and the player accepts the proposed terms. That is meaningful progress, but it does not answer every administrative question. The registration still has to be submitted in the right way, the previous club's role has to be resolved where required, and the competition has to confirm that the player is eligible. Each step has its own evidence. A graphic announcing the move may report an agreement without proving that every later check is complete.

The distinction helps explain why announcements and appearances do not always happen together. A club may be waiting for a document, a clearance or a decision about eligibility. Supporters do not need to guess which one; they can wait for an official update that addresses the relevant step. A registration issue is not automatically a scandal, just as a welcome video is not a substitute for the applicable rules.

## What to check

First identify the competition and the window or registration period being discussed. Then consult its current rules and the relevant official club or competition communication. Ask whether the report describes talks, an agreement, a submitted registration or confirmed eligibility. Those are different stages. For an international move, verify which association process applies; for a domestic move, check the local procedure. Old deadline graphics and unsourced screenshots can be useful clues, but they are not final confirmation.`
  },
  {
    title: 'How a football league table really works (and why tiebreakers cause fights)', category: 'football', daysAgo: 5,
    tags: ['football', 'league-table', 'rules'], featured: true,
    excerpt: 'Points make the table readable; tiebreakers decide what happens when points do not separate teams.',
    content: `## Start with the points

A league table is a running summary of results under a competition’s rules. Teams receive points for outcomes, and the team with the strongest total sits highest. Many leagues use the familiar pattern of more points for a win than a draw, with none for a loss, but competitions publish their own regulations. Do not assume every league or tournament uses the same system.

The table also records matches played, wins, draws, losses, goals scored, goals conceded, and goal difference. Those columns help explain how a team reached its points total. Goal difference is the difference between goals scored and goals conceded. It is useful information, but it only decides a ranking if the regulations say it does.

## When teams are level

If two or more teams finish level on points, the competition needs a tiebreaking order. Some regulations compare overall goal difference first. Others may look at goals scored, head-to-head results, or further criteria. The sequence matters. A team can rank above a rival under one rule and below it under another.

That is why arguments arrive before the final matchday. Fans may be applying a familiar rule from another competition, while the current tournament uses a different order. Even a head-to-head comparison needs definition: which matches count, and what happens if more than two teams are tied?

## Read the rule before the table

The table tells you where a team stands under the results currently recorded. It does not always tell you what will happen if a match is abandoned, a result is changed, or teams finish level. The competition’s regulations cover those edge cases, and the details can change.

When checking a close race, use this simple routine:

- Confirm that the table includes the same number of matches for the teams being compared.
- Check points before studying the secondary columns.
- Find the competition’s published tiebreaking order.
- Treat projections as possibilities until the relevant games are complete.

The table is a useful summary, not a magic verdict. Points create the first ranking; the competition rules settle the fine print. If a debate is getting loud, bring the actual regulation into the conversation. It may not end the argument, but at least everyone will be arguing about the same rulebook.

## Read the columns as a sequence

Start with matches played, because a team with a game in hand is not being compared on precisely the same sample of completed fixtures. Then read points, which usually establish the main order under the competition's format. Only after that should you use goal difference or other columns to understand why teams are separated. A table can display several helpful measures without every measure having ranking authority. A column is information; the regulations decide what it does.

Consider a hypothetical final round where two teams finish level on points. If the rules use overall goal difference before another measure, the table's difference column may be decisive. If the rules use a head-to-head comparison first, that same column may not settle the tie. The example has no universal answer because competitions set their own order. Even the phrase “head to head” needs the rule's definition of which matches count and how a multi-team tie is treated.

## What to check

Use the official table for the correct edition and confirm that postponed or amended matches are reflected. Find the published ranking and tie-breaking rules, including any procedure for an unresolved tie. Separate a live projection from a final classification, and note whether a disciplinary or administrative decision is still pending. If someone points to one statistic as proof, ask whether the rulebook actually gives that statistic priority. That small check turns table talk from vibes into a reproducible explanation.`
  },
  {
    title: 'AFCON qualifying, explained without the headache', category: 'football', daysAgo: 7,
    tags: ['afcon', 'football', 'qualifying'], featured: false,
    excerpt: 'Qualification is a route through a competition’s published format, not a permanent template.',
    content: `## The aim is simple; the route can change

AFCON qualifying determines which national teams reach the Africa Cup of Nations finals. The broad idea is straightforward: teams play the qualification matches set by the competition, earn results, and are ranked according to its regulations. The details are not fixed forever. The number of groups, places, match arrangements, and tiebreaking rules can change between editions, so check the current CAF regulations for the cycle you are following.

That changing format is why an old explainer can create confusion. A past edition may have used one group structure or qualification path, while a later edition uses another. Do not carry forward an old number of places or match dates as if they were permanent.

## How to follow a campaign

Start with the official fixture list and group table for the relevant edition. Check how many teams advance from each group and whether any additional qualification condition applies. Then read the tiebreaking rules before deciding what a draw or narrow win means for the standings.

A result changes the points picture, but its effect depends on the full schedule. Teams may have played different numbers of matches at a given moment. A table can also change after a postponed fixture or an official ruling. Follow the competition’s published updates, not a screenshot detached from its date.

## What supporters should keep separate

There are three different questions: what a team needs to do next, what the current table says, and what the rules say happens if teams finish level. They are related, but they are not the same question. A prediction is not a qualification outcome, and a social post is not a regulation.

For a calm read of the campaign:

- Identify the edition and qualifying cycle.
- Use its official fixtures and standings.
- Check the advancement and tiebreaking rules.
- Recheck after schedule changes or formal decisions.

That is enough to make the format legible without pretending it never changes. The football is the headline; the regulations explain the route. When someone says a team is “already through” or “must win by a certain margin,” ask which current rule supports the claim. The answer should be in the competition material, not memory from a different edition.

## A table is a snapshot

Imagine two teams level on points while one has played an additional fixture. Their positions on the page may look comparable, but the teams have not had the same number of opportunities. A projection can estimate what might happen after the remaining matches; it cannot turn an unplayed game into a result. Likewise, a team may be in a qualifying place at one moment and still have work to do before the process is complete.

Different editions may use different numbers of groups, advancement routes or tie-breaks. A familiar format from an earlier tournament is not a permanent promise. Qualifying can also involve administrative decisions, fixture changes or other provisions described in that edition's documents. The responsible approach is to identify the cycle first, then read the table with the rules that belong to it. This avoids importing a remembered format from another competition and arguing confidently from the wrong page.

## What to check

Confirm the edition, group, completed fixtures and official standings. Find the current rules for who advances and how tied teams are separated. If a claim depends on a remaining fixture or a particular margin, work from the published schedule and formula rather than a fan-made graphic. Recheck after a postponement or formal decision. Qualification is a process with defined steps; a prediction, a live table and a confirmed place are three different statements.`
  },
  {
    title: 'A beginner’s guide to boxing weight classes', category: 'boxing-and-mma', daysAgo: 9,
    tags: ['boxing', 'weight-classes', 'combat-sports'], featured: false,
    excerpt: 'Weight divisions help make matchups fairer, but names and limits depend on the governing rules.',
    content: `## Why weight matters

Boxing divides competitors into weight classes so a contest is not simply a test of who can bring the larger body into the ring. Weight can affect reach, force, movement, and the demands of a bout. A division gives organisers a framework for matching athletes who are closer in size, though it cannot make every matchup identical.

Each class has a defined limit under the rules of the relevant organisation or event. The names of divisions are familiar to many fans, but exact limits and title recognition can vary across sanctioning bodies and jurisdictions. When precision matters, check the event’s official rules rather than relying on a graphic copied from another source.

## The weigh-in is a checkpoint

Before a bout, competitors are weighed under the event’s procedures. The weigh-in confirms whether they are within the required limit. What happens if someone misses weight depends on the contract and regulations. Possible outcomes can include a change to the bout terms or, in some cases, cancellation. There is no single universal response for every event.

The scale also does not tell the whole story of preparation. Athletes and their teams plan training, nutrition, and recovery around a target division. Rapid weight changes can create health risks, so this is not a casual shortcut for a recreational athlete to copy. Professional preparation should be handled by qualified people with the athlete’s wellbeing at the centre.

## Reading a matchup

Weight is one part of a fight, alongside technique, experience, style, and conditioning. A higher division does not automatically mean a better contest, and a smaller difference on the scale does not guarantee equal ability. The class is a boundary for eligibility, not a prediction of the result.

When you see a bout announced, check:

- The division and its limit under that event’s rules.
- Whether the contest is for a title and which body recognises it.
- Whether both athletes made the required weight.
- Any agreed catchweight or special condition.

That small bit of context makes the announcement easier to read. Weight classes are there to organise competition, not to flatten every difference between athletes. Their labels can sound like a complete explanation, but the actual regulations tell you what the matchup means on that particular card.

## The class is a boundary, not a biography

Two athletes in the same division can have different heights, reach, styles and experience. The weight limit sets an eligibility boundary; it does not describe how either person fights or predict who will control the bout. A weigh-in is also a checkpoint at a particular stage of the event. It does not show the full training process or guarantee that a competitor will feel strong when the contest begins.

A catchweight agreement is a separate detail, not a new permanent division. It describes a negotiated limit for a particular bout if the rules and event permit it. The consequences of missing that limit depend on the written agreement and the governing procedures. Avoid treating a headline about a weight issue as proof of what the officials will decide. Check the event's announcement and rules before drawing conclusions.

The health side deserves care. Rapid weight manipulation can be risky, and a professional athlete's preparation should not be turned into a do-it-yourself plan. A recreational person does not need to copy fight-week practices to understand a broadcast. Qualified coaches and health professionals should guide training and weight management.

## What to check

Find the event's stated division or catchweight and the applicable rules. Confirm whether the official weigh-in was completed and whether an announced bout condition changed. Keep weight separate from style, ranking or expected performance. If the conversation turns to a weight cut, look for reliable medical guidance rather than tips from a clip or anonymous post. The scale explains eligibility; it does not tell the whole story of an athlete's ability or wellbeing.`
  },
  {
    title: 'Basketball positions in plain English', category: 'basketball', daysAgo: 11,
    tags: ['basketball', 'positions', 'tactics'], featured: false,
    excerpt: 'The five traditional positions are useful shorthand, while modern roles often overlap.',
    content: `## Five labels, many jobs

Basketball often describes a lineup with five traditional positions: point guard, shooting guard, small forward, power forward, and centre. The labels help explain common responsibilities, but they are not strict job descriptions. Coaches build roles around the players available, the opponent, and the team’s plan.

The point guard is commonly associated with organising the offence and helping move the ball into useful areas. A shooting guard may be asked to create or finish scoring chances from the perimeter. A small forward often balances skills across the court. A power forward can combine interior work with movement farther from the basket. A centre is often involved near the rim, in rebounding, and in protecting the area around the basket.

Those are tendencies, not laws. A player listed at one position may handle the ball, defend a different kind of opponent, or take shots usually associated with another role. The same athlete can be used differently from one team or game plan to another.

## Watch the actions, not just the label

To understand a possession, notice who brings the ball forward, who sets a screen, who cuts toward open space, and who moves to create room for a teammate. On defence, look for communication, switches, help, and rebounding position. Those actions tell you more than a lineup graphic alone.

Spacing is a useful concept. Players try to occupy positions that give teammates room to move and create passing options. A screen can help a teammate find separation, but the defender’s response changes the next decision. One action can make a player temporarily perform a different role.

## A quick viewing guide

- Follow the ball handler to see how the offence begins.
- Watch off-ball players for screens and cuts.
- Notice who helps near the basket and who closes out on shooters.
- Track how the team changes assignments when a screen arrives.

Traditional positions are still useful vocabulary. They give a newcomer a first map of the court. Just keep the map flexible: basketball roles overlap, and a team’s best arrangement may not fit neatly into five boxes. Once you can spot the actions, the names become helpful shorthand rather than a rule that limits what a player can do.

## Roles change with the possession

Picture a player who brings the ball up, passes, then moves without it to set a screen. Their label on a lineup card has not changed, but their job has. A taller player might initiate the offence, while a smaller teammate may defend near the basket for a particular matchup. Coaches choose assignments based on skills, opponent, foul situation and team plan. That flexibility is one reason a position label cannot tell you everything from a box score or broadcast graphic.

Offence and defence can also give the same player different responsibilities. A player may be asked to guard a particular threat, switch after a screen or help and recover. On the other end, that player could space the floor, cut, handle the ball or screen for a teammate. Instead of asking only “what position is this player?”, ask what problem the team is asking them to solve in this moment.

## What to check

Follow a few possessions from the opening action to the shot. Notice who starts the play, who creates a screen, who cuts, and who protects the rim when the ball changes hands. Compare the lineup label with the actions rather than assuming they match perfectly. A roster listing is useful context, not a tactical verdict. If a role seems unusual, look at the matchup and team shape before deciding that a player is simply out of position.`
  },
  {
    title: 'Tennis scoring: why 15, 30, 40?', category: 'tennis', daysAgo: 13,
    tags: ['tennis', 'scoring', 'rules'], featured: false,
    excerpt: 'The score sequence is easy to learn; its origin is less certain than many neat explanations suggest.',
    content: `## The score inside a game

Tennis uses a distinctive sequence for points within a game: love, 15, 30, 40, then game, subject to the rules for reaching the required margin. If both players reach the final tied score, the game can move to a deuce situation. From there, a player generally needs to establish the required advantage and win the next point to close the game. Exact scoring procedures can vary by format, so check the event rules when following a special competition.

Games combine into sets, and sets combine into a match. The number of games or sets needed can depend on the event and match format. A scoreboard therefore has layers: the point score, the current game count, and the set count. Reading all three stops a close moment from looking more mysterious than it is.

## The famous origin question

Why 15, 30, and 40? There are historical explanations, including theories tied to older scoring customs, but a simple, universally proven origin is difficult to establish. The tidy story you hear at a viewing centre may be memorable without being conclusive. It is safer to separate the modern scoring rule from theories about how the names developed.

That uncertainty does not make the scoring system hard to use. Learn the sequence, listen for “deuce” and “advantage,” and check the match format. At deuce, the next point does not automatically end the game under formats that require a margin; the players may need to keep contesting points until one gets the required lead.

## Follow the scoreboard

- Point score tells you the state of the current game.
- Game score tells you how the set is progressing.
- Set score tells you the match position.
- Tie-break and deciding-set rules should be checked for that event.

Tennis scoring rewards patience because a player can be close to winning a game and still need more points. The language has its own rhythm, but the structure is manageable once you keep the levels separate. The numbers 15, 30, and 40 are part of the rulebook; the story of their origin remains a question with more than one explanation.

## Keep game, set and match apart

A point changes the state of a game; a completed game changes the set score; a completed set changes the match position. That ladder is the key to reading a scoreboard. A player may lead in the current game while trailing in the set, or be close to the set while still needing another game under the format. Commentary can move quickly between these layers, so listen for the label attached to the score rather than treating every number as the same kind of progress.

Deuce is a situation inside a game, not a tie in the match. Under a format that requires a margin, the next point can create advantage without ending the game. The return to deuce means the player who had advantage did not close it. Some events use approved alternatives for particular sets or deciding situations. Those formats are not a contradiction; they are rules chosen for that competition and must be identified before interpreting the scoreboard.

## What to check

Confirm the event's game, set and match format, including any deciding-set procedure. Look at the scoreboard labels and listen for whether the announcer is describing a point, game or set. If you are researching the origin of the scoring words, distinguish documented history from a neat theory repeated as fact. The score sequence is stable within a format, while the match structure and origin stories deserve a closer read. The server and returner may also face different choices at deuce than at an ordinary point because the next point can affect advantage. Following the score aloud helps explain why a player chooses a safer serve or a more aggressive return in that moment.`
  },
  {
    title: 'What actually happens on a Formula 1 race weekend', category: 'formula-1', daysAgo: 15,
    tags: ['formula-1', 'racing', 'race-weekend'], featured: false,
    excerpt: 'Practice, qualifying, and the Grand Prix each answer a different question about car and driver performance.',
    content: `## More than one session

A Formula 1 weekend is a sequence of sessions rather than one long race. Practice gives teams and drivers time to learn about the circuit and assess how the car behaves. Engineers study the information they collect and adjust the setup within the rules. The weekend schedule can vary, including when a sprint format is used, so check the official timetable for the event you are watching.

Qualifying is a separate contest that determines starting positions for the relevant race under the format in force. It rewards a driver’s ability to complete a fast lap while managing traffic, tyre preparation, and changing track conditions. A good qualifying position can help, but it does not decide the Grand Prix result.

## Race day is a moving calculation

The race asks teams to manage pace, tyres, fuel use within the regulations, traffic, pit stops, and changing conditions. A driver may be asked to protect a tyre, build a gap, or respond to a rival’s strategy. Teams make decisions with information that changes during the race; a plan is a guide, not a promise that every stop will happen at the originally intended moment.

Safety procedures can also change the shape of a race. If an incident or conditions require it, officials may neutralise or suspend the event under the regulations. The exact procedures and consequences depend on the rulebook. A result should be read alongside official timing and any decisions made after the chequered flag.

## What to watch

- Practice: how drivers describe balance and grip, and what teams are testing.
- Qualifying: preparation, clean track space, and the final lap effort.
- The race: tyre choices, pit timing, traffic, and how a team reacts.
- Official updates: penalties, safety decisions, and the final classification.

The points system, sprint format, and weekend schedule can change over time. Avoid applying one season’s details to another without checking the current FIA and championship regulations. The useful habit is to ask what each session is meant to decide. Practice informs, qualifying sets the relevant grid, and the Grand Prix tests the plan under pressure. That makes the weekend easier to follow without pretending every event uses an identical timetable.

## Separate pace from purpose

A fast lap in practice does not automatically predict the starting order or race outcome. Teams can be evaluating different setups, fuel loads, tyre plans or run lengths, and the public timing display does not explain every test. Qualifying is more directly about position under its format, but the session itself may contain stages and timing rules that vary. The race then adds strategy, traffic and changing conditions. A single number from one session needs its context before it becomes a claim about performance.

For example, a driver may set a strong practice time while another programme is focused on gathering information over repeated laps. That does not prove which car is better; it shows why session purpose matters. Likewise, starting near the front can offer track-position advantages without guaranteeing the final classification. Penalties or post-session decisions may affect the grid, so official documents matter alongside the live broadcast.

## What to check

Use the event's official timetable and identify whether the weekend includes a sprint format. Check the current sporting and technical regulations for how each session affects the relevant starting order. For a final result, distinguish provisional timing from the official classification and note any decisions still pending. Avoid comparing raw practice times without considering the run and conditions. The weekend makes more sense when each session is read as evidence for a different question. Weather can also change the value of an earlier observation: a setup that felt balanced in one condition may need another response later. Teams work within rules that limit what can be changed and when, so a visible adjustment is only one part of a larger engineering decision.`
  },
  {
    title: 'Reading a 100m sprint: reaction time, top speed, and the lean', category: 'athletics', daysAgo: 17,
    tags: ['athletics', 'sprinting', 'track'], featured: false,
    excerpt: 'A short race is a chain of phases, and the finish-line dip is only one small part of the picture.',
    content: `## The race begins before full speed

A 100m sprint is short enough that every phase matters. At the start, athletes respond to the signal and drive out of the blocks. Reaction time describes the interval between the signal and an athlete’s response under the timing system. It is one piece of performance, not a complete measure of who ran the best race.

The opening steps focus on acceleration. A sprinter gradually rises into a more upright position while applying force and building speed. The transition is not a single switch. It is a coordinated effort involving posture, stride, and the ability to keep producing force while moving quickly.

## Speed and relaxation

As the race develops, the athlete aims to reach and maintain high speed. At this pace, unnecessary tension can make movement less efficient. Coaches often talk about relaxation, but that does not mean the athlete is passive. The body is working hard; the aim is to avoid extra movement that does not help the stride.

The final section asks the runner to preserve mechanics while fatigue rises. A competitor may look as if they are slowing even when they are still moving very fast. The finish is measured at the line under the competition’s timing rules, and the exact procedures are set by the current regulations.

## The lean is not a shortcut

At the finish, athletes may dip their torso as they reach the line. A well-timed lean can affect how the torso crosses, but throwing the head or arms forward too early can disrupt balance and speed. The whole race cannot be rescued by a dramatic final movement. The best finish comes after a strong, controlled run through the line.

When watching a sprint, notice:

- The first steps and how the athlete builds speed.
- Whether posture rises smoothly after the drive phase.
- How well the runner keeps form late in the race.
- The torso’s position at the finish, rather than the foot alone.

False-start rules, reaction thresholds, and timing procedures are governed by the competition rules and can be updated. Check the current rules before interpreting a disqualification or a close finish. The 100m may look simple from the stands, but its result comes from a sequence: respond, accelerate, run efficiently, and cross the line under control.

## What a camera can and cannot tell you

A broadcast angle is useful for seeing rhythm and posture, but it may distort how close athletes are or when a particular movement happened. The official timing system and finish-line procedure determine the result under the event rules. Reaction time is a measurement associated with the start, not a complete ranking of athletic ability. A quick response can be paired with a weaker run, while a slightly later one can precede a strong performance. One visible phase should not be treated as the whole race.

Technique is individual. A coach may adjust an athlete's start, stride rhythm or finish approach based on their movement and training. Copying another sprinter's posture from a clip can ignore differences in strength, mobility and experience. The useful lesson for a viewer is to recognise phases, not diagnose an athlete from a few seconds of video. The finish lean matters only if it is timed within the athlete's full acceleration and stride pattern.

## What to check

For a close finish, consult official timing and the competition's current procedures. For a start decision, check the applicable false-start rule rather than assuming every event uses the same interpretation. Notice whether the visual evidence is a side view or a perspective shot. Separate reaction measurement, running mechanics and finish-line judgement. That approach makes the analysis clearer and avoids turning one camera frame into a complete verdict on a performance.`
  },
  {
    title: 'The business of sports rights: who pays to put the match on your screen', category: 'football', daysAgo: 19,
    tags: ['sports-rights', 'broadcasting', 'business'], featured: false,
    excerpt: 'Broadcast rights connect competitions, media companies, platforms, advertisers, and viewers.',
    content: `## A right is permission to show

Sports rights are permissions to distribute a competition or event through specified channels and territories. A rights holder may grant a broadcaster or streaming platform permission to show certain matches, highlights, or related material under an agreement. The details matter: the agreement can define where, when, and how the content may be used.

The buyer pays because live sport can attract an audience. That audience may support subscriptions, advertising, sponsorship, or a mix of commercial models. The competition or rights holder receives revenue under the deal, while the distributor hopes the content helps bring viewers to its service. The arrangement is a business calculation, not a guarantee that every match will be widely available.

## Several parties share the picture

The competition organises or controls the event rights under its governance arrangements. Clubs, leagues, federations, production crews, broadcasters, platforms, sponsors, and advertisers may all have roles. Their exact relationships vary. A production company may create the feed; a broadcaster may package and distribute it; a platform may provide the technology viewers use.

Rights can be sold as a package or divided by territory, platform, language, or type of content. An agreement may distinguish live coverage from highlights or clips. That is why seeing a short clip online does not necessarily mean a platform can show the full live event. The permission attached to one use may not cover another.

## What the viewer experiences

For a viewer, the deal appears as a channel listing, subscription, broadcast schedule, or stream. Availability may depend on location and the rights acquired for that territory. Rights arrangements change over time, so old information about where to watch should be checked against the current official listing.

The money side is only part of the story. Distribution choices influence access, production quality, commentary options, and how highlights circulate. A rights deal can increase the resources around a competition, while exclusive arrangements can also limit where audiences find it.

When you hear that a company “owns the rights,” ask what exactly that means: which competition, which territory, which platforms, and which kinds of content? Those details turn a broad headline into a useful explanation. The match reaches your screen through a chain of permissions, production work, commercial decisions, and distribution technology.

## A right is narrower than a slogan

Suppose a distributor can show live coverage in one territory but only highlights elsewhere. Both permissions may come from the same broad deal, yet they create different viewing options. A platform may also have rights to one competition but not every event connected to it. The contract, not the phrase “exclusive rights,” explains the scope. Rights can be divided by territory, platform, language, live versus delayed use, or other agreed categories.

The production feed is another part of the chain. Cameras and commentary are coordinated to create a programme, while the distributor decides how to package and carry it. A technical outage or local scheduling choice can affect what a viewer sees without changing the underlying ownership of the rights. Commercial relationships are complex; a broadcast appearance alone does not reveal who owns a club, competition or media company.

## What to check

Look for the official broadcaster or competition listing for your location and the event in question. Read the wording carefully: live coverage, highlights and clips can have different permissions. Check whether a listing is current, which platform carries it and whether availability depends on territory. If a report says a company owns the rights, ask which competition, term, territory and format it covers. Those details separate a useful explanation from a headline that sounds bigger than the deal.`
  },
  {
    title: 'How Nigeria’s budget cycle works, in plain terms', category: 'business', daysAgo: 21,
    tags: ['business', 'public-finance', 'budget'], featured: false,
    excerpt: 'A budget is a plan for public revenue and spending that moves through proposal, approval, execution, and review.',
    content: `## A plan, not a bag of cash

A public budget sets out expected revenue and planned spending for a period. In Nigeria, the federal budget process involves the executive preparing and presenting a proposal and the legislature considering it under the constitutional and statutory framework. State and local government processes have their own institutions and rules. The exact timetable and instruments can change, so use current official documents when following a live budget cycle.

The proposal is a plan. Approval gives it legal and political authority according to the applicable process, but it does not mean every planned project is instantly funded or completed. Revenue may differ from expectations, priorities can compete, and implementation depends on administrative and procurement steps.

## From proposal to implementation

After a budget is presented, lawmakers examine assumptions, allocations, and priorities. They may debate or amend the proposal as permitted by the rules. Once approved and assented to through the required process, agencies use the authorised budget to guide spending. Releases, cash availability, procurement, and project delivery all affect what happens next.

This creates a useful distinction between allocation and outcome. An allocation is a planned amount for a purpose. An outcome is what people experience after the money has been released, spent, and converted into a service or completed project. Reading the allocation alone cannot prove that delivery happened.

## Follow the money with documents

To understand a budget claim, identify the level of government, the fiscal period, and the official document being discussed. Then ask whether the figure refers to a proposal, an approved appropriation, a release, actual spending, or a reported result. Those terms describe different stages.

- Read the relevant budget or appropriation document.
- Compare planned allocations with implementation reports.
- Check whether a figure is federal, state, or local.
- Look for the period and definitions used in the report.

Public finance can be technical, but the basic questions are plain: where is revenue expected to come from, what has been authorised, who is responsible for delivery, and what evidence shows progress? The budget cycle gives citizens a way to ask those questions. Current dates, procedures, and figures should always be checked against official information rather than carried over from an older explainer.

## A plan has several checkpoints

Think of a public budget as a chain of documents and decisions rather than one announcement. A proposal communicates priorities and assumptions; an approval authorises spending through the applicable process; implementation records show what was released or used; and audit or performance reports examine what happened. Each document answers a different question. A proposed allocation is not proof of money spent, and a reported expenditure is not by itself proof that a service reached its intended users.

This distinction helps when a headline uses the word “budget” loosely. Ask whether it refers to a proposal, a lawfully approved plan, a release, a payment or a completed outcome. Also identify the level of government and period, because separate authorities prepare and report their own plans. Public documents may use technical accounting labels; a glossary or explanatory note can clarify them without turning the reader into an accountant.

## What to check

Find the official document for the relevant government and fiscal period. Confirm its status and definitions before comparing figures, then look for implementation or audit material that speaks to delivery. Check whether a number is planned, authorised, released or spent. Procedures and legal frameworks can change, so use current official publications and avoid treating commentary as the underlying record. The goal is to follow the stages, not to turn a budget into a partisan scorecard.`
  },
  {
    title: 'Why exchange rates move your cost of living', category: 'business', daysAgo: 23,
    tags: ['business', 'exchange-rate', 'cost-of-living'], featured: false,
    excerpt: 'Currency movements can affect imported inputs, local prices, and business decisions through several channels.',
    content: `## One rate can travel through many prices

An exchange rate describes how one currency trades against another. When the naira changes value relative to a currency used by suppliers, the cost of imported goods or inputs can change in local-currency terms. Businesses may then adjust prices, absorb some of the change, find another supplier, or change how much they buy. The effect is not automatic or identical across products.

Many goods sold locally use a mix of imported and domestic inputs. A manufacturer might source some materials abroad and others at home. Transport, energy, financing, taxes, and competition also influence the final price. That is why a currency move can show up at different times and by different amounts across the economy.

## The pass-through is uneven

If a business has inventory purchased earlier, it may not face the new cost immediately. A supplier may use contracts set in advance. A retailer may decide to hold a price to keep customers or change it when stock is replenished. The exchange rate is one factor in a chain of decisions, not a price tag that updates every shelf overnight.

Currency movements can also affect people and businesses in different ways. Someone paying for an imported service may notice a direct change. An exporter may receive foreign-currency revenue but still have local costs. A household that buys mostly locally produced goods may feel indirect effects through inputs, fuel, or distribution.

## Read a price change carefully

When a price rises, ask what portion of the product’s cost is exposed to foreign currency and when the inputs were purchased. Also ask what else changed: supply, transport, taxes, financing, or demand. A single explanation can be tempting, but several forces can act together.

- Separate the exchange rate from inflation, which describes a broader pattern in prices.
- Check whether a claim refers to an official, market, or transaction-specific rate.
- Look at the period being compared.
- Avoid assuming every business faces identical costs.

Exchange rates matter because trade connects local decisions to prices elsewhere. But the route from currency movement to household spending includes contracts, inventories, competition, and policy. A careful explanation follows those links instead of blaming every expensive item on one number. Rates and rules change, so use current and clearly defined sources when discussing a specific movement.

## Follow the cost through a business

Imagine a local maker buys a component from abroad, stores it, then assembles it with locally sourced materials. A currency movement may affect the next purchase of that component, but not necessarily the stock already on the shelf. The business might have agreed a price earlier, have a supplier contract, or pay for transport and storage in local currency. When it changes its selling price depends on replacement costs, competition and how much of the change it can absorb.

That chain explains why consumers may notice effects at different times. A product with imported ingredients can respond differently from one with mostly local inputs. A service may be affected through equipment, software or another indirect cost. The exchange rate is one link, not a complete explanation for every price. An increase can coincide with a change in supply, taxes, distribution or demand, so a single cause should not be assumed without evidence.

## What to check

When comparing a rate, identify which market or transaction it describes and the period being considered. For a product claim, ask which inputs are imported, when they were bought and what other costs changed. Keep exchange-rate movement distinct from inflation, which describes a broader pattern in prices. Use a current, clearly defined source for rates and official data for broader measures. A good explanation follows the cost path instead of treating a currency headline as a universal price calculator.`
  },
  {
    title: 'How Nollywood films get from set to screen', category: 'entertainment', daysAgo: 25,
    tags: ['nollywood', 'film', 'entertainment'], featured: false,
    excerpt: 'A film moves through creative, production, legal, and distribution decisions before it reaches an audience.',
    content: `## The work starts before the camera

A film begins with a story idea that develops into a script or another production plan. Producers consider the creative direction, financing, schedule, locations, cast, and crew. The exact process varies from project to project. A small production and a large one may organise the work differently, but both need people and resources to bring the idea to the screen.

Before filming, a team may develop the script, arrange permissions, cast roles, plan scenes, and coordinate equipment. Production schedules help people know where they need to be and what needs to be ready. Changes are common: locations can shift, scenes can be revised, and practical constraints can affect the original plan.

## From set to finished cut

During production, performers and crew capture the scenes and sound needed for the film. The director guides the creative work, while departments manage camera, lighting, sound, art, costumes, and other parts of the set. Roles differ between productions, and the team works within the schedule and resources available.

After filming, post-production can include editing, sound work, music, colour, visual effects, and checks for the intended release format. The footage is shaped into a coherent film. Producers and creative leads make decisions about pacing and final delivery, while legal and technical requirements may need attention before distribution.

## Finding an audience

Distribution is the route from finished work to viewers. A film may be planned for cinemas, television, a streaming service, or another channel. Agreements define where and how it can be shown. Release plans can include publicity and audience engagement, but the best route depends on the project and the available deal.

- Development turns an idea into a production plan.
- Production captures the scenes and sound.
- Post-production shapes and prepares the film.
- Distribution connects the finished work with an audience.

These stages can overlap, and not every film follows the same path. The useful point is that “filming wrapped” does not mean a film is ready to watch. Editing, sound, delivery, rights, and release planning all take work. Nollywood contains many kinds of projects and business arrangements; avoid assuming one production story explains the whole industry. The credits are a good reminder that a screen story is built by a large team.

## One stage can create decisions for another

Consider a scene that is captured successfully but needs a change in pacing. The editor may shape the scene from available takes, while sound work clarifies dialogue and atmosphere. A music choice can affect rights and licensing; a colour or effects pass can add technical requirements. These decisions may happen in parallel, and a change to one element can require another review. The hand-off from one department to another is why production records, version labels and communication matter.

Distribution is also a planning choice, not a button pressed after the final export. A team needs to know what format, rights, classification or delivery materials a particular outlet requires. Those requirements depend on the agreement and location, and can change. A finished film may be ready for one route while still needing work for another. “Wrapped” usually refers to production activity, not every legal, technical or commercial step that follows.

## What to check

When someone describes a film's release, ask which stage they mean: production complete, final cut approved, rights cleared, delivery accepted or audience release. Look for an official release statement and the relevant distribution agreement, not only a set photo. If comparing two projects, remember that scale and workflow differ. The broad pipeline is useful vocabulary; the actual path depends on the creative plan, resources, contracts and current requirements.`
  },
];

module.exports = { categories, articles };
