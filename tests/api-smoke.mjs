import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const baseURL = process.env.CHORES_API_URL || "http://localhost:8080";
const tokenA = process.env.CHORES_TOKEN_A;
const tokenB = process.env.CHORES_TOKEN_B;
const couponCode = process.env.CHORES_TEST_COUPON_CODE || "COZYHOME500";
const couponValue = Number(process.env.CHORES_TEST_COUPON_VALUE || 500);

async function request(path, { token, method = "GET", data, key, expected = "ok" } = {}) {
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  if (data !== undefined) headers["Content-Type"] = "application/json";
  if (key) headers["Idempotency-Key"] = key;
  const response = await fetch(new URL("/api" + path, baseURL), {
    method,
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(15_000),
  });
  const content = await response.text();
  let body;
  if (content) {
    assert.match(response.headers.get("content-type") || "", /application\/json/,
      method + " " + path + " returned non-JSON, HTTP " + response.status);
    body = JSON.parse(content);
  }
  const label = method + " " + path + " returned HTTP " + response.status;
  if (expected === "ok") assert.ok(response.ok, label);
  if (expected === "denied") assert.ok([403, 404].includes(response.status), label);
  if (expected === "unauthorized") assert.equal(response.status, 401, label);
  if (typeof expected === "number") assert.equal(response.status, expected, label);
  if (!response.ok) {
    assert.ok(response.status < 500, label);
    assert.equal(typeof body?.error, "string", label + " without a JSON error");
  }
  return { ok: response.ok, body, status: response.status };
}

function client(token) {
  return {
    async state() { return (await request("/state", { token })).body; },
    async send(path, data, { method = "POST", expected = "ok", key } = {}) {
      return request(path, { token, data, method, expected, key });
    },
  };
}

function find(list, key, value) {
  const entry = list.find((candidate) => candidate[key] === value);
  assert.ok(entry, "Missing " + key + "=" + value);
  return entry;
}

async function run() {
  await request("/state", { expected: "unauthorized" });
  await request("/state", { token: "invalid-token", expected: "unauthorized" });
  await request("/household", { method: "POST", data: { name: "Anonymous" }, expected: "unauthorized" });
  console.log("PASS missing and invalid credentials");
  if (!tokenA && !tokenB) {
    console.log("Skipping write scenarios. Provide two fresh disposable profiles to run them.");
    return;
  }
  assert.ok(tokenA && tokenB && tokenA !== tokenB, "Set two different CHORES_TOKEN_* values.");
  assert.ok(Number.isSafeInteger(couponValue) && couponValue > 0,
    "Set CHORES_TEST_COUPON_VALUE to a positive integer.");

  const a = client(tokenA);
  const b = client(tokenB);
  const [beforeA, beforeB] = await Promise.all([a.state(), b.state()]);
  assert.ok(beforeA.household === null && beforeB.household === null,
    "Both profiles must be fresh and outside any household.");
  assert.ok(beforeA.profile.id && beforeB.profile.id);
  assert.notEqual(beforeA.profile.id, beforeB.profile.id);
  for (const field of ["members", "rooms", "templates", "tasks", "rewards", "items", "inventory", "furniture"]) {
    assert.deepEqual(beforeA[field], [], field + " must start as an empty array");
  }
  assert.deepEqual(beforeA.placements, {});
  const marker = Date.now().toString(36);
  const householdName = "QA " + marker;
  const roomName = "Kitchen " + marker;
  const templateTitle = "Wipe counter " + marker;
  const templateDescription = "Use the cloth beside the sink.";
  const raceTitle = "Wipe counter again " + marker;
  const publishDescription = "Wipe the backsplash too.";
  const dueDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const { body: created } = await a.send("/household", { name: householdName });
  assert.ok(created.inviteCode);
  await a.send("/rooms", { name: roomName });
  const initialRooms = (await a.state()).rooms;
  const room = find(initialRooms, "name", roomName);
  const otherRoom = initialRooms.find((entry) => entry.id !== room.id);
  assert.ok(otherRoom, "Expected a seeded room to move the template into");
  const presets = [{title:"Wash",estimate:10,icon:"dish",background:"mint"}, {title:"Dry",estimate:5}];
  const addPresets = (templates, roomId = room.id, options) => a.send("/templates/import", {roomId, templates}, options);
  const beforeImport = await a.state();
  await addPresets([...presets, {title:"invalid",estimate:0}], room.id, {expected:400});
  assert.equal((await a.state()).templates.length, beforeImport.templates.length);
  await Promise.all([addPresets([...presets, presets[0]]), addPresets(presets)]);
  const imported = await a.state();
  assert.equal(imported.templates.length, beforeImport.templates.length + 2);
  assert.equal(imported.tasks.length, beforeImport.tasks.length);
  for (const preset of presets) {
    const saved = find(imported.templates, "title", preset.title);
    assert.equal(saved.roomId, room.id);
    assert.equal(saved.estimate, preset.estimate);
    assert.equal(saved.recurrence ?? "none", "none");
  }
  await a.send("/templates", {
    roomId: room.id, title: templateTitle, estimate: 10, description: templateDescription, icon: "spray", background: "sky",
  });
  for (const invalid of [{ estimate: 0 }, { description: "家".repeat(201) }, { background: "unknown" }]) {
    const input = { roomId: room.id, title: templateTitle, estimate: 10, ...invalid };
    await a.send("/templates", input, { expected: 400 });
    await a.send("/tasks", { tasks: [input] }, { expected: 400 });
  }
  const template = find((await a.state()).templates, "title", templateTitle);
  assert.equal(template.roomId, room.id);
  assert.equal(template.estimate, 10);
  assert.equal(template.description, templateDescription);
  assert.equal(template.icon, "spray");
  assert.equal(template.background, "sky");
  const taskBatch = {
    tasks: [
      { title: templateTitle, estimate: 10, dueDate, templateId: template.id },
      { title: raceTitle, estimate: 35, description: publishDescription, dueDate, templateId: template.id },
    ],
  };
  const publishKey = randomUUID();
  const [published, replayed] = await Promise.all([
    a.send("/tasks", taskBatch, { key: publishKey }),
    a.send("/tasks", taskBatch, { key: publishKey }),
  ]);
  assert.deepEqual(published.body, replayed.body);
  await a.send("/tasks", { tasks: [taskBatch.tasks[0]] }, { key: publishKey, expected: 409 });
  const beforeJoin = await a.state();
  assert.equal(beforeJoin.tasks.length, 2, "A retried task batch must only be published once");
  const task = find(beforeJoin.tasks, "title", templateTitle);
  const raceTask = find(beforeJoin.tasks, "title", raceTitle);
  assert.equal(beforeJoin.household.name, householdName);
  assert.equal(task.creatorId, beforeA.profile.id);
  assert.equal(task.dueDate, dueDate);
  assert.ok(Number.isFinite(Date.parse(task.publishedAt)));
  assert.equal(task.status, "open");
  assert.equal(task.roomId, room.id);
  assert.equal(task.description, templateDescription);
  assert.equal(task.icon, "spray");
  assert.equal(task.background, "sky");
  assert.equal(raceTask.estimate, 35);
  assert.equal(raceTask.description, publishDescription);
  assert.equal(raceTask.roomId, room.id);
  assert.equal(raceTask.icon, "spray");
  assert.deepEqual(find(beforeJoin.templates, "id", template.id), template);
  assert.equal((await b.state()).household, null);
  await b.send("/rooms", { name: "Room without a household" }, { expected: "denied" });
  await b.send("/tasks/" + task.id + "/claim", {}, { expected: "denied" });
  assert.equal(find((await a.state()).rooms, "id", room.id).name, roomName);
  const { body: invitation } = await a.send("/invite", {});
  assert.ok(invitation.inviteCode);
  await b.send("/join", { code: invitation.inviteCode });
  const joined = await b.state();
  assert.equal(joined.household.id, beforeJoin.household.id);
  assert.equal(find(joined.members, "id", beforeA.profile.id).id, beforeA.profile.id);
  assert.equal(find(joined.tasks, "id", task.id).status, "open");
  console.log("PASS household creation, private writes and invitation");
  console.log("PASS concurrent task publishing retry and conflicting key reuse");

  const changedTitle = "Clean countertop " + marker;
  await a.send("/templates/" + template.id, {
    roomId: otherRoom.id, title: changedTitle, estimate: 25, description: "Use a dry cloth.", icon: "broom", background: "sand",
  }, { method: "PATCH" });
  const edited = await b.state();
  const movedTemplate = find(edited.templates, "id", template.id);
  assert.equal(movedTemplate.title, changedTitle);
  assert.equal(movedTemplate.roomId, otherRoom.id);
  assert.equal(movedTemplate.description, "Use a dry cloth.");
  assert.equal(movedTemplate.icon, "broom");
  assert.equal(movedTemplate.background, "sand");
  assert.equal(movedTemplate.estimate, 25);
  const snapshot = edited;
  assert.deepEqual(find(snapshot.tasks, "id", task.id), task);
  assert.deepEqual(find(snapshot.tasks, "id", raceTask.id), raceTask);
  console.log("PASS template room, description and icon, independent task overrides and snapshots");

  const quickTask = {
    title: "Quick tidy " + marker,
    urgent: true,
    description: "Collect items left in this room.",
    icon: "basket",
    estimate: 15,
    roomId: room.id,
    dueDate,
    saveAsTemplate: true,
  };
  const quickKey = randomUUID();
  await Promise.all([
    a.send("/tasks", { tasks: [quickTask] }, { key: quickKey }),
    a.send("/tasks", { tasks: [quickTask] }, { key: quickKey }),
  ]);
  const quickState = await b.state();
  assert.equal(find(quickState.tasks, "title", quickTask.title).urgent, true);
  assert.equal(quickState.tasks.length, snapshot.tasks.length + 1);
  assert.equal(quickState.templates.length, snapshot.templates.length + 1);
  const addedTask = find(quickState.tasks, "title", quickTask.title);
  const addedTemplate = find(quickState.templates, "title", quickTask.title);
  for (const field of ["title", "description", "icon", "estimate", "roomId"]) {
    assert.equal(addedTask[field], quickTask[field]);
    assert.equal(addedTemplate[field], quickTask[field]);
  }
  assert.equal(addedTask.dueDate, quickTask.dueDate);

  const foreignRoomId = process.env.CHORES_FOREIGN_ROOM_ID;
  const unavailableRoomId = foreignRoomId || randomUUID();
  const updatedRoom = {name:roomName,categories:["客厅","餐厅"]};
  await a.send("/rooms/"+unavailableRoomId, updatedRoom, {method:"PATCH",expected:404});
  await a.send("/rooms/"+room.id, {...updatedRoom,categories:["未知"]}, {method:"PATCH",expected:400});
  await a.send("/rooms/"+room.id, updatedRoom, {method:"PATCH"});
  assert.deepEqual(find((await b.state()).rooms,"id",room.id).categories, updatedRoom.categories);
  assert.ok(!quickState.rooms.some((entry) => entry.id === unavailableRoomId),
    "CHORES_FOREIGN_ROOM_ID must identify a room outside the test household");
  await a.send("/tasks", { tasks: [
    { ...quickTask, title: "Rolled-back valid quick " + marker },
    { ...quickTask, title: "Rejected quick " + marker, roomId: unavailableRoomId },
  ] }, { expected: 404 });
  await a.send("/tasks", { tasks: [
    { ...quickTask, title: "Roomless template " + marker, roomId: undefined },
  ] }, { expected: 400 });
  const afterRejectedSave = await b.state();
  assert.deepEqual(afterRejectedSave.tasks, quickState.tasks);
  assert.deepEqual(afterRejectedSave.templates, quickState.templates);
  const changes = {title:"Updated "+marker,estimate:20,roomId:otherRoom.id,urgent:false};
  const editPath = "/tasks/"+addedTask.id;
  await b.send(editPath, changes, {method:"PATCH",expected:409});
  await a.send(editPath, {...changes,roomId:unavailableRoomId}, {method:"PATCH",expected:404});
  await a.send(editPath, changes, {method:"PATCH"});
  assert.deepEqual(find((await b.state()).tasks,"id",addedTask.id), {...addedTask,...changes});
  assert.deepEqual(find((await a.state()).templates,"id",addedTemplate.id),addedTemplate);
  console.log("PASS atomic quick task/template creation and rollback for " +
    (foreignRoomId ? "foreign household room" : "unavailable room"));

  const taskPath = "/tasks/" + task.id;
  await b.send(taskPath + "/claim", {});
  const claimed = find((await a.state()).tasks, "id", task.id);
  assert.equal(claimed.status, "claimed");
  assert.equal(claimed.assigneeId, beforeB.profile.id);
  await b.send(taskPath + "/release", {});
  assert.equal(find((await a.state()).tasks, "id", task.id).status, "open");
  await b.send(taskPath + "/claim", {});
  const [startA, startB] = await Promise.all([a.state(), b.state()]);
  const maxMinutes = task.estimate * 2;
  await b.send(taskPath + "/complete", { minutes: maxMinutes + 1 }, { expected: 400 });
  const results = await Promise.all([
    b.send(taskPath + "/complete", { minutes: maxMinutes }, { expected: "settled" }),
    b.send(taskPath + "/complete", { minutes: maxMinutes }, { expected: "settled" }),
  ]);
  assert.ok(results.some((entry) => entry.ok), "At least one completion must succeed");
  await b.send(taskPath + "/complete", { minutes: maxMinutes }, { expected: "settled" });
  await a.send(taskPath, changes, {method:"PATCH",expected:409});
  await a.send(taskPath+"/delete",{assigneeId:(await b.state()).profile.id},{expected:409});
  const [endA, endB] = await Promise.all([a.state(), b.state()]);
  const done = find(endA.tasks, "id", task.id);
  assert.equal(done.status, "completed");
  assert.equal(done.minutes, maxMinutes);
  assert.equal(endA.profile.balance, startA.profile.balance + 1);
  assert.equal(endB.profile.balance, startB.profile.balance + maxMinutes);
  assert.equal(find(endA.members, "id", beforeB.profile.id).minutes,
    find(startA.members, "id", beforeB.profile.id).minutes + maxMinutes);
  assert.deepEqual(endA.rewards.filter(reward => reward.taskId === task.id), [
    {taskId: task.id, kind: "creator", coins: 1},
  ]);
  assert.deepEqual(endB.rewards.filter(reward => reward.taskId === task.id), [
    {taskId: task.id, kind: "task", coins: maxMinutes},
  ]);
  await b.send("/rewards/seen", {taskId: task.id, kind: "creator"});
  assert.ok((await a.state()).rewards.some(reward => reward.taskId === task.id));
  await b.send("/rewards/seen", {taskId: task.id, kind: "task"});
  assert.ok(!(await b.state()).rewards.some(reward => reward.taskId === task.id));
  console.log("PASS claim, release and exactly-once completion rewards");

  const racePath = "/tasks/" + raceTask.id + "/claim";
  const [aClaim, bClaim] = await Promise.all([
    a.send(racePath, {}, { expected: "settled" }),
    b.send(racePath, {}, { expected: "settled" }),
  ]);
  assert.notEqual(aClaim.ok, bClaim.ok, "Exactly one distinct member wins a claim race");
  assert.equal(aClaim.ok ? bClaim.status : aClaim.status, 409);
  assert.equal(find((await b.state()).tasks, "id", raceTask.id).assigneeId,
    aClaim.ok ? beforeA.profile.id : beforeB.profile.id);
  console.log("PASS concurrent claim has one winner");

  const secondPath = "/tasks/" + raceTask.id;
  if (bClaim.ok) {
    await b.send(secondPath + "/release", {});
    await a.send(secondPath + "/claim", {});
  }
  await a.send(secondPath + "/complete", { minutes: 4 });
  const ownAfter = await a.state();
  assert.deepEqual(ownAfter.rewards.filter(reward => reward.taskId === raceTask.id), [
    {taskId: raceTask.id, kind: "task", coins: 4},
    {taskId: raceTask.id, kind: "creator", coins: 1},
  ]);
  await a.send("/rewards/seen", {taskId: raceTask.id, kind: "task"});
  assert.deepEqual((await a.state()).rewards.filter(reward => reward.taskId === raceTask.id), [
    {taskId: raceTask.id, kind: "creator", coins: 1},
  ]);
  assert.equal(ownAfter.profile.balance, endA.profile.balance + 5);
  assert.equal(find(ownAfter.members, "id", beforeA.profile.id).minutes,
    find(endA.members, "id", beforeA.profile.id).minutes + 4);
  const unaffordableItem = ownAfter.items.find((entry) => !entry.owned && entry.price > ownAfter.profile.balance);
  assert.ok(unaffordableItem, "Expected at least one decoration outside the fresh profile's budget");
  await a.send("/purchase", { itemId: unaffordableItem.id }, { expected: 409 });
  await a.send("/place", { itemId: unaffordableItem.id }, { expected: 400 });
  const unchanged = await a.state();
  assert.equal(unchanged.profile.balance, ownAfter.profile.balance);
  assert.equal(find(unchanged.items, "id", unaffordableItem.id).owned, false);
  assert.equal(unchanged.placements[unaffordableItem.slot], undefined);
  console.log("PASS own-task combined rewards and no partial purchase on insufficient funds");

  const redemptions = await Promise.all([
    a.send("/redeem", { code: couponCode }, { expected: "settled" }),
    a.send("/redeem", { code: couponCode }, { expected: "settled" }),
  ]);
  assert.ok(redemptions.some((entry) => entry.ok), "At least one coupon redemption must succeed");
  const funded = await a.state();
  assert.equal(funded.profile.balance, ownAfter.profile.balance + couponValue);
  const item = funded.items.find((entry) => entry.id === "books" && !entry.owned && entry.price <= funded.profile.balance);
  assert.ok(item, "Expected at least one affordable unowned decoration");
  await a.send("/purchase", { itemId: item.id });
  await a.send("/purchase", { itemId: item.id }, { expected: "settled" });
  const purchased = await a.state();
  assert.equal(purchased.profile.balance, funded.profile.balance - item.price);
  assert.equal(find(purchased.items, "id", item.id).owned, true);
  await a.send("/place", { itemId: item.id });
  assert.equal((await a.state()).placements[item.slot], item.id);
  console.log("PASS coupon, single charge and room decoration placement");

  const instanceA = { itemId: item.id, ownerId: beforeA.profile.id };
  const instanceB = { itemId: item.id, ownerId: beforeB.profile.id };
  assert.deepEqual((await b.state()).inventory, [instanceA]);
  const layout = { ...instanceA, x: 0.6, z: 0.9, rotation: 90 };
  await b.send("/place", layout);
  assert.deepEqual((await a.state()).furniture, [layout]);
  await b.send("/place", { ...layout, rotation: 45 }, { expected: 400 });
  await b.send("/place", { ...layout, x: 4 }, { expected: 409 });
  await b.send("/place", { ...layout, x: -2, z: -1 }, { expected: 409 });
  await b.send("/place", { ...layout, ownerId: randomUUID() }, { expected: 400 });
  assert.deepEqual((await a.state()).furniture, [layout]);
  await b.send("/place", { ...instanceA, remove: true });
  assert.deepEqual((await a.state()).furniture, []);
  assert.deepEqual((await a.state()).inventory, [instanceA]);

  await b.send("/redeem", { code: couponCode });
  await b.send("/purchase", { itemId: item.id });
  const attempts = await Promise.all([
    a.send("/place", layout, { expected: "settled" }),
    b.send("/place", { ...layout, ...instanceB }, { expected: "settled" }),
  ]);
  assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409]);
  const other = attempts[0].ok ? instanceB : instanceA;
  await a.send("/place", { ...other, x: -1, z: 1.2, rotation: 270 });
  const shared = await b.state();
  assert.equal(shared.inventory.length, 2);
  assert.equal(shared.furniture.length, 2);
  assert.deepEqual((await a.state()).furniture, shared.furniture);
  console.log("PASS shared furniture, rotation, blocked zones, storage and concurrent placement");

  const fridge = { ...layout, x: -3.2, z: 0 };
  await b.send("/place", fridge);
  await a.send("/place", { ...fridge, ...instanceB }, { expected: 409 });
  await a.send("/place", { ...fridge, z: 0.6 }, { expected: 409 });
  assert.deepEqual((await a.state()).furniture.find(p => p.ownerId === instanceA.ownerId), fridge);
  await a.send("/place", { ...fridge, z: 1.8 });
  await a.send("/purchase", { itemId: "dining-table" });
  const table = { itemId: "dining-table", ownerId: instanceA.ownerId, x: 1, z: 0, rotation: 90 };
  await a.send("/place", { ...table, x: -3.2, z: 1.8 }, { expected: 409 });
  await a.send("/place", table);
  await b.send("/place", { ...layout, x: 1.35, z: 0 }, { expected: 409 });
  await b.send("/place", { ...layout, x: 1, z: 0 });
  await b.send("/place", { ...table, x: 1.4 }, { expected: 409 });
  await a.send("/place", { itemId: table.itemId, remove: true });
  assert.equal((await b.state()).furniture.length, 2);
  console.log("PASS fridge, sink exclusion, hob, rotated tabletop and removal");

  const utcDay = new Date();
  const weekday = utcDay.getUTCDay() || 7;
  const today = utcDay.toISOString().slice(0, 10);
  const scheduled = { roomId: room.id, title: "定期验收 " + marker, estimate: 5, recurrenceTimezone: "UTC" };
  await a.send("/templates", { ...scheduled, recurrence: "daily" });
  let recurringState = await b.state();
  const schedule = find(recurringState.templates, "title", scheduled.title);
  const instances = state => state.tasks.filter(entry => entry.title === scheduled.title);
  assert.equal(schedule.recurrence, "daily");
  assert.equal(instances(recurringState).length, 1);
  assert.equal(instances(recurringState)[0].dueDate, today);
  assert.equal(instances(recurringState)[0].automaticallyPublished, true);
  assert.equal(instances(recurringState)[0].urgent, false);
  await a.send("/tasks/"+instances(recurringState)[0].id, changes, {method:"PATCH",expected:409});
  await a.send("/tasks/"+instances(recurringState)[0].id+"/delete",{},{expected:409});
  const schedulePath = "/templates/" + schedule.id;
  await Promise.all([
    a.send(schedulePath, { ...scheduled, recurrence: "daily" }, { method: "PATCH" }),
    b.send(schedulePath, { ...scheduled, recurrence: "daily" }, { method: "PATCH" }),
  ]);
  assert.equal(instances(await b.state()).length, 1);
  await b.send(schedulePath, scheduled, { method: "PATCH" });
  assert.equal(find((await a.state()).templates, "id", schedule.id).recurrence, "daily");
  await b.send("/tasks", { tasks: [{ ...scheduled, templateId: schedule.id, dueDate: today }] });
  assert.equal(instances(await b.state()).length, 2, "Manual publishing must still work on a scheduled day");
  await a.send(schedulePath, { ...scheduled, recurrence: "none" }, { method: "PATCH" });
  recurringState = await b.state();
  assert.equal(find(recurringState.templates, "id", schedule.id).recurrence, "none");
  assert.equal(instances(recurringState).length, 2);
  assert.deepEqual(instances(recurringState).map(task=>task.automaticallyPublished).sort(), [false,true]);

  const weekly = { ...scheduled, title: "每周验收 " + marker, recurrence: "weekly", background: "lavender" };
  const otherWeekday = (weekday % 7) + 1;
  await a.send("/templates", { ...weekly, recurrenceWeekday: 0 }, { expected: 400 });
  for (const invalid of [[], [0, weekday], [weekday, weekday]]) {
    await a.send("/templates", { ...weekly, recurrenceWeekdays: invalid }, { expected: 400 });
  }
  await a.send("/templates", { ...weekly, recurrenceWeekday: otherWeekday });
  recurringState = await b.state();
  const weeklyTemplate = find(recurringState.templates, "title", weekly.title);
  assert.equal(weeklyTemplate.recurrenceWeekday, otherWeekday);
  assert.deepEqual(weeklyTemplate.recurrenceWeekdays, [otherWeekday]);
  assert.ok(!recurringState.tasks.some(entry => entry.title === weekly.title));
  const selectedWeekdays = [weekday, otherWeekday].sort((a, b) => a - b);
  const weeklyPath = "/templates/" + weeklyTemplate.id;
  for (const days of [[...selectedWeekdays].reverse(), selectedWeekdays]) {
    await a.send(weeklyPath, { ...weekly, recurrenceWeekdays: days }, { method: "PATCH" });
  }
  recurringState = await b.state();
  assert.deepEqual(find(recurringState.templates, "id", weeklyTemplate.id).recurrenceWeekdays, selectedWeekdays);
  const weeklyInstances = recurringState.tasks.filter(entry => entry.title === weekly.title);
  assert.equal(weeklyInstances.length, 1);
  assert.equal(weeklyInstances[0].dueDate, today);
  assert.equal(weeklyInstances[0].background, "lavender");
  const automaticTask = weeklyInstances[0];
  await b.send("/tasks/" + automaticTask.id + "/claim", {});
  const creatorBefore = await a.state();
  const assigneeBefore = await b.state();
  for (let attempt = 0; attempt < 2; attempt++) {
    await b.send("/tasks/" + automaticTask.id + "/complete", { minutes: 5 });
  }
  const creatorAfter = await a.state();
  const assigneeAfter = await b.state();
  assert.equal(creatorAfter.profile.balance, creatorBefore.profile.balance);
  assert.equal(assigneeAfter.profile.balance, assigneeBefore.profile.balance + 5);
  assert.ok(!creatorAfter.rewards.some(reward => reward.taskId === automaticTask.id));
  assert.deepEqual(assigneeAfter.rewards.filter(reward => reward.taskId === automaticTask.id), [
    {taskId: automaticTask.id, kind: "task", coins: 5},
  ]);
  console.log("PASS automatic tasks award completion coins only, including retries");
  console.log("PASS daily and multi-day weekly publishing, duplicate protection, manual publish and disabling");
  const ids = [weeklyTemplate.id, schedule.id];
  await a.send("/templates/delete",{roomId:room.id,ids:[...ids,randomUUID()]},{expected:409});
  await a.send("/templates/delete",{roomId:room.id,ids});
  const afterDelete = await b.state();
  assert.ok(!afterDelete.templates.some(item=>ids.includes(item.id)));
  assert.deepEqual(afterDelete.tasks,assigneeAfter.tasks);
  await b.send(editPath+"/delete",{},{expected:409});
  await b.send(editPath+"/claim",{});
  await a.send(editPath+"/delete",{assigneeId:null},{expected:409});
  await a.send(editPath+"/delete",{assigneeId:assigneeAfter.profile.id});
  assert.ok(!(await b.state()).tasks.some(item=>item.id===addedTask.id));
  const manual = instances(afterDelete).find(item=>!item.automaticallyPublished);
  await b.send("/tasks/"+manual.id+"/delete",{});
  assert.ok(!(await a.state()).tasks.some(item=>item.id===manual.id));
  console.log("PASS live API scenarios for " + householdName);
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
