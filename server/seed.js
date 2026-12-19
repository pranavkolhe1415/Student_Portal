const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('./config/db');
const User = require('./models/User');
const Group = require('./models/Group');
const Task = require('./models/Task');
const Submission = require('./models/Submission');
const Meeting = require('./models/Meeting');
const Notification = require('./models/Notification');
const MessageThread = require('./models/MessageThread');
const Message = require('./models/Message');
const Classroom = require('./models/Classroom');
const Assessment = require('./models/Assessment');
const AssessmentSubmission = require('./models/AssessmentSubmission');

async function seedDatabase({ clearExisting = true } = {}) {
  if (clearExisting) {
    await Promise.all([
      User.deleteMany({}),
      Group.deleteMany({}),
      Task.deleteMany({}),
      Submission.deleteMany({}),
      Meeting.deleteMany({}),
      Notification.deleteMany({}),
      MessageThread.deleteMany({}),
      Message.deleteMany({}),
      Classroom.deleteMany({}),
      Assessment.deleteMany({}),
      AssessmentSubmission.deleteMany({}),
    ]);
  }

  // 1. Create 1 Admin, 3 Faculty (Staff), 15 Students
  const admin = await User.create({
    name: 'Dr. Eleanor Vance',
    email: 'admin@portal.edu',
    password: 'Password@123',
    role: 'Admin',
    department: 'Academic Governance',
    employeeId: 'ADM-001',
    designation: 'Dean of Academic Systems',
    avatarColor: '#4f46e5',
  });

  const staffDocs = [
    {
      name: 'Prof. Julian Mercer',
      email: 'julian.mercer@portal.edu',
      password: 'Password@123',
      role: 'Staff',
      department: 'Computer Science',
      employeeId: 'FAC-101',
      designation: 'Associate Professor (AI & Systems)',
      subjects: ['Distributed Systems', 'Cloud Architecture'],
      assignedCohorts: ['2026-CS-A', '2026-CS-B'],
      assignedMentor: null,
      avatarColor: '#0891b2',
    },
    {
      name: 'Dr. Priya Nair',
      email: 'priya.nair@portal.edu',
      password: 'Password@123',
      role: 'Staff',
      department: 'Computer Science',
      employeeId: 'FAC-102',
      designation: 'Professor (Distributed Computing)',
      subjects: ['Systems Performance', 'Applied Machine Learning'],
      assignedCohorts: ['2026-CS-A', '2026-CS-B'],
      assignedMentor: null,
      avatarColor: '#059669',
    },
    {
      name: 'Prof. Marcus Thorne',
      email: 'marcus.thorne@portal.edu',
      password: 'Password@123',
      role: 'Staff',
      department: 'Electronics & IoT',
      employeeId: 'FAC-201',
      designation: 'Assistant Professor (Embedded Systems)',
      subjects: ['Embedded IoT Architecture', 'Edge Telemetry'],
      assignedCohorts: ['2026-EC-A'],
      assignedMentor: null,
      avatarColor: '#7c3aed',
    },
  ];

  const staff = [];
  for (const s of staffDocs) {
    staff.push(await User.create(s));
  }

  const studentNames = [
    { name: 'Aarav Sharma', dept: 'Computer Science', batch: '2026-CS-A', roll: 'CS2601', mentorIdx: 0 },
    { name: 'Maya Lin', dept: 'Computer Science', batch: '2026-CS-A', roll: 'CS2602', mentorIdx: 0 },
    { name: 'Liam O\'Connor', dept: 'Computer Science', batch: '2026-CS-A', roll: 'CS2603', mentorIdx: 0 },
    { name: 'Zoya Khan', dept: 'Computer Science', batch: '2026-CS-A', roll: 'CS2604', mentorIdx: 0 },
    { name: 'Ethan Brooks', dept: 'Computer Science', batch: '2026-CS-A', roll: 'CS2605', mentorIdx: 1 },
    { name: 'Sophia Chen', dept: 'Computer Science', batch: '2026-CS-A', roll: 'CS2606', mentorIdx: 1 },
    { name: 'Noah Patel', dept: 'Computer Science', batch: '2026-CS-B', roll: 'CS2607', mentorIdx: 1 },
    { name: 'Isabella Rossi', dept: 'Computer Science', batch: '2026-CS-B', roll: 'CS2608', mentorIdx: 1 },
    { name: 'Lucas Fernandez', dept: 'Computer Science', batch: '2026-CS-B', roll: 'CS2609', mentorIdx: 0 },
    { name: 'Ananya Iyer', dept: 'Computer Science', batch: '2026-CS-B', roll: 'CS2610', mentorIdx: 0 },
    { name: 'Oliver Grant', dept: 'Electronics & IoT', batch: '2026-EC-A', roll: 'EC2601', mentorIdx: 2 },
    { name: 'Chloe Dubois', dept: 'Electronics & IoT', batch: '2026-EC-A', roll: 'EC2602', mentorIdx: 2 },
    { name: 'Rohan Kulkarni', dept: 'Electronics & IoT', batch: '2026-EC-A', roll: 'EC2603', mentorIdx: 2 },
    { name: 'Hannah Kim', dept: 'Electronics & IoT', batch: '2026-EC-A', roll: 'EC2604', mentorIdx: 2 },
    { name: 'Daniel Adeyemi', dept: 'Computer Science', batch: '2026-CS-B', roll: 'CS2611', mentorIdx: 1 },
  ];

  const palette = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#7c3aed', '#e11d48'];
  const students = [];
  for (let i = 0; i < studentNames.length; i++) {
    const item = studentNames[i];
    const emailSlug = item.name.toLowerCase().replace(/[^a-z]+/g, '.');
    students.push(
      await User.create({
        name: item.name,
        email: i === 0 ? 'student@portal.edu' : `${emailSlug}@portal.edu`,
        password: 'Password@123',
        role: 'Student',
        department: item.dept,
        batch: item.batch,
        rollNumber: item.roll,
        designation: 'Final Year Undergraduate',
        assignedMentor: staff[item.mentorIdx]._id,
        avatarColor: palette[i % palette.length],
      })
    );
  }

  // 2. Create 4 Groups (3 Verified, 1 Pending Verification)
  const group1 = await Group.create({
    name: 'Apex Distributed Systems',
    groupCode: 'TY-CS-PRJ-2026-3458',
    subject: 'Distributed Systems',
    description: 'Building a fault-tolerant Raft consensus telemetry dashboard and distributed job scheduler.',
    department: 'Computer Science',
    batch: '2026-CS-A',
    leader: students[0]._id,
    members: [students[0]._id, students[1]._id, students[2]._id],
    mentor: staff[0]._id,
    status: 'Verified',
    verifiedBy: staff[0]._id,
    verifiedAt: new Date(Date.now() - 10 * 86400000),
    staffRemarks: 'Strong team balance across backend and frontend.',
  });

  const group2 = await Group.create({
    name: 'NeuralDoc Lab',
    description: 'OCR & clinical document classification pipeline with human-in-the-loop verification.',
    department: 'Computer Science',
    batch: '2026-CS-A',
    leader: students[3]._id,
    members: [students[3]._id, students[4]._id, students[5]._id],
    mentor: staff[1]._id,
    status: 'Verified',
    verifiedBy: staff[1]._id,
    verifiedAt: new Date(Date.now() - 9 * 86400000),
    staffRemarks: 'Approved for Capstone Track A.',
  });

  const group3 = await Group.create({
    name: 'EdgeGrid IoT',
    description: 'Low-power LoRaWAN smart campus energy metering and anomaly detection.',
    department: 'Electronics & IoT',
    batch: '2026-EC-A',
    leader: students[10]._id,
    members: [students[10]._id, students[11]._id, students[12]._id, students[13]._id],
    mentor: staff[2]._id,
    status: 'Verified',
    verifiedBy: staff[2]._id,
    verifiedAt: new Date(Date.now() - 7 * 86400000),
    staffRemarks: 'Hardware lab allocation confirmed.',
  });

  const group4 = await Group.create({
    name: 'QuantumMesh Collective',
    description: 'Zero-trust microservice gateway with real-time policy observability.',
    department: 'Computer Science',
    batch: '2026-CS-B',
    leader: students[6]._id,
    members: [students[6]._id, students[7]._id, students[8]._id],
    invitedPeers: [students[9]._id],
    mentor: staff[0]._id,
    status: 'Pending Verification',
  });

  // 3. Create Dual-Path Tasks / Problem Statements
  const pastDeadline = new Date(Date.now() - 2 * 86400000);
  const futureDeadline1 = new Date(Date.now() + 7 * 86400000);
  const futureDeadline2 = new Date(Date.now() + 14 * 86400000);

  const task1 = await Task.create({
    title: 'Phase 1: System Architecture & Threat Model Blueprint',
    description:
      'Design a complete C4 architecture diagram, database schema ERD, API contract specification, and STRIDE threat model for your capstone project.',
    domain: 'Software Architecture',
    objectives: [
      'Deliver C4 Context & Container diagrams',
      'Define REST API contract & RBAC permission matrix',
      'Document failure modes and recovery strategy',
    ],
    pathType: 'Staff-Assigned',
    mode: 'Group',
    proposalStatus: 'Active',
    createdBy: staff[0]._id,
    assignedStaff: staff[0]._id,
    assignedGroups: [group1._id, group2._id, group3._id],
    department: 'Computer Science',
    deadline: pastDeadline,
    maxMarks: 100,
    aiAnalysis: {
      summary: 'Group Software Architecture deliverable focused on C4 modeling, RBAC, and threat analysis.',
      complexity: 'High',
      keyMilestones: [
        'C4 Context & Container diagrams',
        'Relational/Document schema specification',
        'STRIDE threat model & mitigation table',
        'Architecture review presentation',
      ],
      suggestedRubric: [
        'Architecture Clarity (30%)',
        'Security & Threat Coverage (25%)',
        'Schema Normalization & Indexing (25%)',
        'Documentation Quality (20%)',
      ],
      provider: 'structured-analyzer (ollama-ready)',
      analyzedAt: new Date(Date.now() - 5 * 86400000),
    },
  });

  const task2 = await Task.create({
    title: 'Algorithmic Benchmark & Latency Profiling Report',
    description:
      'Implement and benchmark two competing concurrency or data-processing strategies on a standardized dataset. Submit reproducible scripts and p95/p99 latency charts.',
    domain: 'Systems Performance',
    objectives: [
      'Implement baseline vs optimized engine',
      'Capture throughput and tail-latency metrics',
      'Submit reproducible test harness ZIP',
    ],
    pathType: 'Staff-Assigned',
    mode: 'Independent',
    proposalStatus: 'Active',
    createdBy: staff[1]._id,
    assignedStaff: staff[1]._id,
    assignedStudents: [students[0]._id, students[1]._id, students[2]._id, students[3]._id, students[4]._id],
    department: 'Computer Science',
    deadline: futureDeadline1,
    maxMarks: 50,
  });

  const task3 = await Task.create({
    title: 'Self-Healing Raft Log Compaction Visualizer',
    description:
      'Student-proposed interactive web simulator demonstrating Raft leader election, network partitions, and snapshot log compaction in real time.',
    domain: 'Distributed Systems',
    objectives: [
      'Interactive 5-node cluster simulation',
      'Packet drop and partition injection controls',
      'Deterministic state replay timeline',
    ],
    pathType: 'Student-Proposed',
    mode: 'Group',
    proposalStatus: 'Approved',
    createdBy: students[0]._id,
    assignedStaff: staff[0]._id,
    assignedGroups: [group1._id],
    department: 'Computer Science',
    deadline: futureDeadline2,
    maxMarks: 100,
    reviewFeedback: 'Excellent proposal! Approved for full-semester implementation.',
  });

  const task4 = await Task.create({
    title: 'Federated Edge Anomaly Detector for Campus HVAC',
    description:
      'Proposed privacy-preserving federated learning prototype where edge sensors train lightweight anomaly models locally without centralizing raw telemetry.',
    domain: 'AI / IoT',
    objectives: [
      'Simulate 4 edge nodes with synthetic HVAC telemetry',
      'Implement FedAvg aggregation round',
      'Evaluate precision/recall vs centralized baseline',
    ],
    pathType: 'Student-Proposed',
    mode: 'Group',
    proposalStatus: 'Pending Review',
    createdBy: students[10]._id,
    assignedStaff: staff[2]._id,
    assignedGroups: [group3._id],
    department: 'Electronics & IoT',
    deadline: futureDeadline2,
    maxMarks: 100,
  });

  // 4. Create Submissions (including Submitted, Evaluated, and Non-Submitted past deadline for Reason-Lock demonstration)
  await Submission.create({
    task: task1._id,
    group: group1._id,
    status: 'Evaluated',
    latestSubmittedAt: new Date(Date.now() - 3 * 86400000),
    marks: 92,
    feedback: 'Exceptional C4 diagrams and clear STRIDE threat mitigations. Well structured.',
    evaluatedBy: staff[0]._id,
    evaluatedAt: new Date(Date.now() - 1 * 86400000),
    evaluationLocked: true,
    versions: [
      {
        versionNumber: 1,
        files: [
          {
            filename: 'apex-architecture-v1.pdf',
            originalName: 'Apex_Architecture_Draft_v1.pdf',
            mimeType: 'application/pdf',
            size: 1420500,
            url: '/uploads/demo-placeholder.pdf',
          },
        ],
        notes: 'Initial draft with C4 Level 1 & 2.',
        submittedBy: students[0]._id,
        submittedAt: new Date(Date.now() - 4 * 86400000),
      },
      {
        versionNumber: 2,
        files: [
          {
            filename: 'apex-architecture-final.pdf',
            originalName: 'Apex_Architecture_Final_v2.pdf',
            mimeType: 'application/pdf',
            size: 2150400,
            url: '/uploads/demo-placeholder.pdf',
          },
        ],
        notes: 'Added STRIDE matrix and sequence diagrams per mentor feedback.',
        submittedBy: students[1]._id,
        submittedAt: new Date(Date.now() - 3 * 86400000),
      },
    ],
  });

  await Submission.create({
    task: task1._id,
    group: group2._id,
    status: 'Submitted',
    latestSubmittedAt: new Date(Date.now() - 2.5 * 86400000),
    versions: [
      {
        versionNumber: 1,
        files: [
          {
            filename: 'neuraldoc-blueprint.zip',
            originalName: 'NeuralDoc_Architecture_Package.zip',
            mimeType: 'application/zip',
            size: 3840000,
            url: '/uploads/demo-placeholder.zip',
          },
        ],
        notes: 'Includes ERD, OpenAPI spec, and OCR pipeline flow.',
        submittedBy: students[3]._id,
        submittedAt: new Date(Date.now() - 2.5 * 86400000),
      },
    ],
  });

  // Non-Submitted past deadline for Group 3 on Task 1 (tests Reason-Lock!)
  await Submission.create({
    task: task1._id,
    group: group3._id,
    status: 'Non-Submitted',
  });

  // Independent Task 2 submissions
  await Submission.create({
    task: task2._id,
    student: students[0]._id,
    status: 'Submitted',
    latestSubmittedAt: new Date(Date.now() - 1 * 86400000),
    versions: [
      {
        versionNumber: 1,
        files: [
          {
            filename: 'aarav-benchmark.zip',
            originalName: 'Aarav_Latency_Benchmark_v1.zip',
            mimeType: 'application/zip',
            size: 980200,
            url: '/uploads/demo-placeholder.zip',
          },
        ],
        notes: 'P95/P99 benchmark across 10k concurrent requests.',
        submittedBy: students[0]._id,
        submittedAt: new Date(Date.now() - 1 * 86400000),
      },
    ],
  });

  await Submission.create({
    task: task2._id,
    student: students[1]._id,
    status: 'Pending',
  });

  await Submission.create({
    task: task2._id,
    student: students[2]._id,
    status: 'Non-Submitted',
    nonSubmissionReason: 'Medical Problem',
    nonSubmissionRemarks: 'Medical certificate submitted to department office; extension granted.',
    marks: 38,
    feedback: 'Adjusted evaluation based on interim lab notebook and approved medical leave.',
    evaluatedBy: staff[1]._id,
    evaluatedAt: new Date(Date.now() - 12 * 3600000),
    evaluationLocked: true,
  });

  await Submission.create({
    task: task2._id,
    student: students[3]._id,
    status: 'Pending',
  });

  await Submission.create({
    task: task2._id,
    student: students[4]._id,
    status: 'Pending',
  });

  await Submission.create({
    task: task3._id,
    group: group1._id,
    status: 'Pending',
  });

  // 5. Create Meetings with Reschedule Loop + Collaborative MOM
  const tomorrow = new Date(Date.now() + 1 * 86400000);
  tomorrow.setHours(14, 30, 0, 0);

  const nextWeek = new Date(Date.now() + 4 * 86400000);
  nextWeek.setHours(11, 0, 0, 0);

  const nextWeekAfternoon = new Date(nextWeek.getTime() + 2 * 3600000);

  const yesterday = new Date(Date.now() - 1 * 86400000);
  yesterday.setHours(16, 0, 0, 0);

  await Meeting.create({
    title: 'Department Capstone Calibration Sync',
    agenda: 'Align faculty evaluation rubrics, cohort progress milestones, and mid-semester review schedules.',
    scheduledAt: nextWeek,
    durationMinutes: 45,
    venueOrLink: 'https://meet.portal.edu/faculty-sync',
    meetingType: 'ADMIN_STAFF',
    subject: 'Academic Governance',
    organizer: admin._id,
    targetGroups: [],
    attendees: [
      { user: staff[0]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
      { user: staff[1]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
      { user: staff[2]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
    ],
    status: 'Scheduled',
    mom: {
      discussionPoints: [],
      actionItems: [],
      summary: '',
      momLocked: false,
    },
  });

  await Meeting.create({
    title: 'Sprint 2 Architecture & Milestone Review',
    agenda: 'Review Raft log compaction simulation progress, API error budgets, and upcoming deliverable timeline.',
    scheduledAt: tomorrow,
    durationMinutes: 45,
    venueOrLink: 'https://meet.portal.edu/apex-sprint2',
    meetingType: 'STAFF_STUDENT',
    subject: 'Distributed Systems',
    organizer: staff[0]._id,
    targetGroups: [group1._id],
    attendees: [
      { user: students[0]._id, attendanceStatus: 'Present', rsvpStatus: 'Pending', joined: true },
      { user: students[1]._id, attendanceStatus: 'Pending', rsvpStatus: 'Reschedule Requested', joined: false, respondedAt: new Date() },
      { user: students[2]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
    ],
    rescheduleRequests: [
      {
        requestedBy: students[1]._id,
        proposedDateTime: new Date(tomorrow.getTime() + 2 * 3600000),
        reason: 'Overlapping Algorithms lab exam from 2:00 PM to 3:30 PM.',
        status: 'Pending',
      },
    ],
    status: 'Reschedule Pending',
    mom: {
      discussionPoints: [
        {
          text: 'Confirmed 5-node cluster state serialization format using JSON snapshots.',
          author: staff[0]._id,
          authorName: staff[0].name,
        },
        {
          text: 'Need deterministic seed option in UI for reproducible failure injection demos.',
          author: students[0]._id,
          authorName: students[0].name,
        },
      ],
      actionItems: [
        {
          title: 'Add partition toggle controls to Raft canvas',
          ownerName: 'Maya Lin',
          dueDate: futureDeadline1,
          completed: false,
        },
        {
          title: 'Publish API benchmark harness to shared repo',
          ownerName: 'Aarav Sharma',
          dueDate: futureDeadline1,
          completed: true,
        },
      ],
      summary: 'Cluster snapshot schema agreed; pending lab exam reschedule confirmation for Sprint 2 walkthrough.',
      momLocked: false,
    },
  });

  await Meeting.create({
    title: 'NeuralDoc OCR Pipeline Kickoff',
    agenda: 'Align on dataset labeling guidelines, precision targets, and evaluation rubric.',
    scheduledAt: nextWeekAfternoon,
    durationMinutes: 60,
    venueOrLink: 'https://meet.portal.edu/neuraldoc',
    meetingType: 'STAFF_STUDENT',
    subject: 'Systems Performance',
    organizer: staff[1]._id,
    targetGroups: [group2._id],
    attendees: [
      { user: students[3]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
      { user: students[4]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
      { user: students[5]._id, attendanceStatus: 'Pending', rsvpStatus: 'Pending', joined: false },
    ],
    status: 'Scheduled',
    mom: {
      discussionPoints: [],
      actionItems: [],
      summary: '',
      momLocked: false,
    },
  });

  await Meeting.create({
    title: 'Phase 1 Gate Review & Official Sign-off',
    agenda: 'Finalize Phase 1 deliverables and lock compliance checklist.',
    scheduledAt: yesterday,
    durationMinutes: 30,
    venueOrLink: 'Boardroom 104',
    meetingType: 'STAFF_STUDENT',
    subject: 'Distributed Systems',
    organizer: staff[0]._id,
    targetGroups: [group1._id],
    attendees: [
      { user: students[0]._id, attendanceStatus: 'Present', rsvpStatus: 'Pending', joined: true },
      { user: students[1]._id, attendanceStatus: 'Present', rsvpStatus: 'Pending', joined: true },
      { user: students[2]._id, attendanceStatus: 'Present', rsvpStatus: 'Pending', joined: true },
    ],
    status: 'Completed',
    mom: {
      discussionPoints: [
        {
          text: 'All 3 team members presented Phase 1 architecture diagrams and threat mitigations.',
          author: staff[0]._id,
          authorName: staff[0].name,
        },
      ],
      actionItems: [
        {
          title: 'Proceed to Phase 2 implementation sprint',
          ownerName: 'Apex Distributed Systems',
          completed: true,
        },
      ],
      summary: 'Phase 1 formally approved with 92/100 score. Team cleared for implementation sprint.',
      momLocked: true,
      finalizedBy: staff[0]._id,
      finalizedAt: yesterday,
    },
  });

  // 6. Seed Notifications
  await Notification.insertMany([
    {
      recipient: students[0]._id,
      sender: staff[0]._id,
      type: 'EVALUATION',
      title: 'Deliverable Evaluated (92/100)',
      message: 'Prof. Julian Mercer graded Phase 1: System Architecture & Threat Model Blueprint.',
      link: '/submissions',
    },
    {
      recipient: students[0]._id,
      sender: staff[0]._id,
      type: 'MEETING',
      title: 'Upcoming Sprint 2 Review',
      message: 'Sprint 2 Architecture & Milestone Review scheduled with Prof. Julian Mercer.',
      link: '/meetings',
    },
    {
      recipient: staff[0]._id,
      sender: students[1]._id,
      type: 'MEETING',
      title: 'Reschedule Request from Maya Lin',
      message: 'Maya Lin requested to move Sprint 2 Review by 2 hours due to Algorithms lab exam.',
      link: '/meetings',
    },
    {
      recipient: staff[0]._id,
      sender: students[6]._id,
      type: 'GROUP',
      title: 'Group Verification Pending',
      message: 'QuantumMesh Collective is awaiting your verification.',
      link: '/groups',
    },
    {
      recipient: staff[2]._id,
      sender: students[10]._id,
      type: 'PROPOSAL',
      title: 'New Student Proposal',
      message: 'Oliver Grant submitted "Federated Edge Anomaly Detector for Campus HVAC" for review.',
      link: '/tasks',
    },
    {
      recipient: admin._id,
      type: 'SYSTEM',
      title: 'Semester Governance Ready',
      message: '15 students, 3 faculty mentors, and 4 project groups initialized.',
      link: '/admin/users',
    },
  ]);

  // 7. Seed Google Classroom-Style Classrooms & Assessments
  const classroom1 = await Classroom.create({
    subjectName: 'Distributed Systems',
    section: '2026-CS-A',
    description: 'Consensus protocols, replication, fault tolerance, and distributed observability.',
    joiningCode: '9A1HEC',
    teacher: staff[0]._id,
    enrolledStudents: [students[0]._id, students[1]._id, students[2]._id],
    announcements: [
      {
        title: 'Week 4 Lecture Deck & Raft Paper Reference',
        body: 'Review Sections 5.1–5.4 of the Raft extended paper before Friday\'s lab review.',
        author: staff[0]._id,
        authorName: staff[0].name,
        attachments: [
          {
            filename: 'demo-placeholder.pdf',
            originalName: 'Raft_Consensus_Notes.pdf',
            mimeType: 'application/pdf',
            size: 102400,
            url: '/uploads/demo-placeholder.pdf',
          },
        ],
      },
    ],
  });

  const classroom2 = await Classroom.create({
    subjectName: 'Systems Performance',
    section: '2026-CS-A',
    description: 'Profiling tail latency, lock-free queues, and kernel eBPF tracing.',
    joiningCode: '7B2KMP',
    teacher: staff[1]._id,
    enrolledStudents: [students[0]._id, students[3]._id, students[4]._id],
    announcements: [],
  });

  const assessment1 = await Assessment.create({
    classroom: classroom1._id,
    teacher: staff[0]._id,
    title: 'Lab 2: Leader Election State Machine Diagram',
    instructions: 'Attach a clean PDF or architecture archive showing term transitions, RequestVote RPC flow, and split-vote recovery.',
    dueDate: futureDeadline1,
    maxPoints: 50,
    attachments: [
      {
        filename: 'demo-placeholder.pdf',
        originalName: 'Lab2_Rubric_Spec.pdf',
        mimeType: 'application/pdf',
        size: 64500,
        url: '/uploads/demo-placeholder.pdf',
      },
    ],
    classComments: [
      {
        author: staff[0]._id,
        authorName: staff[0].name,
        authorRole: 'Staff',
        text: 'Feel free to ask clarifying questions here or in private comments.',
      },
    ],
  });

  const assessment2 = await Assessment.create({
    classroom: classroom1._id,
    teacher: staff[0]._id,
    title: 'Lab 1: RPC Heartbeat Wire Protocol',
    instructions: 'Submit serialized AppendEntries payload definitions and timeout benchmark logs.',
    dueDate: pastDeadline,
    maxPoints: 25,
  });

  await AssessmentSubmission.create({
    assessment: assessment1._id,
    classroom: classroom1._id,
    student: students[0]._id,
    status: 'Assigned',
  });
  await AssessmentSubmission.create({
    assessment: assessment1._id,
    classroom: classroom1._id,
    student: students[1]._id,
    status: 'Turned In',
    turnedInAt: new Date(Date.now() - 3600000),
    files: [
      {
        filename: 'demo-placeholder.pdf',
        originalName: 'Maya_Election_FSM.pdf',
        mimeType: 'application/pdf',
        size: 88200,
        url: '/uploads/demo-placeholder.pdf',
      },
    ],
  });
  await AssessmentSubmission.create({
    assessment: assessment1._id,
    classroom: classroom1._id,
    student: students[2]._id,
    status: 'Assigned',
  });

  await AssessmentSubmission.create({
    assessment: assessment2._id,
    classroom: classroom1._id,
    student: students[0]._id,
    status: 'Turned In',
    turnedInAt: new Date(Date.now() - 3 * 86400000),
    files: [
      {
        filename: 'demo-placeholder.pdf',
        originalName: 'Aarav_Lab1_Wire_Protocol.pdf',
        mimeType: 'application/pdf',
        size: 74200,
        url: '/uploads/demo-placeholder.pdf',
      },
    ],
  });
  await AssessmentSubmission.create({
    assessment: assessment2._id,
    classroom: classroom1._id,
    student: students[1]._id,
    status: 'Assigned', // Past due -> shows in Missing tab!
  });
  await AssessmentSubmission.create({
    assessment: assessment2._id,
    classroom: classroom1._id,
    student: students[2]._id,
    status: 'Assigned',
  });

  // 8. Seed Initial Admin <-> Staff Message Thread
  const thread1 = await MessageThread.create({
    teacher: staff[0]._id,
    admin: admin._id,
    subject: 'Lab Allocation Request for Distributed Systems Cohort',
    lastMessagePreview: 'Good afternoon Dr. Vance, could we reserve Innovation Lab 302 for Friday sprint reviews?',
    lastMessageAt: new Date(Date.now() - 1800000),
  });

  await Message.create({
    thread: thread1._id,
    sender: staff[0]._id,
    recipient: admin._id,
    subject: 'Lab Allocation Request for Distributed Systems Cohort',
    body: 'Good afternoon Dr. Vance, could we reserve Innovation Lab 302 for Friday sprint reviews? All 3 project teams are ready for hardware telemetry testing.',
    status: 'delivered',
    deliveredAt: new Date(Date.now() - 1790000),
  });

  console.log('[Seed] Database populated: 1 Admin, 3 Staff, 15 Students, 4 Groups, 4 Tasks, 9 Submissions, 4 Meetings, 2 Classrooms, 1 Message Thread.');
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await seedDatabase({ clearExisting: true });
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('[Seed Error]', err);
      process.exit(1);
    }
  })();
}

module.exports = { seedDatabase };
