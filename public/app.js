const params = new URLSearchParams(window.location.search);
const examId = params.get("exam");
let sessionId = null;
let timeLeft = 0;
let timerInterval = null;

// ===== TEACHER =====
function createExam() {
  const title = document.getElementById("title").value;
  const duration = document.getElementById("duration").value;
  const formLink = document.getElementById("formLink").value;

  fetch("/createExam", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, duration, formLink })
  })
    .then(res => res.json())
    .then(data => {
      document.getElementById("linkBox").innerText = data.link;
    });
}

function loadRequests() {
  fetch("/requests")
    .then(res => res.json())
    .then(data => {
      const box = document.getElementById("requests");
      if (!box) return;

      box.innerHTML = "";
      data.forEach(r => {
        box.innerHTML += `
          <div>
            ${r.sessionId}
            <button onclick="decision('${r.sessionId}','approve')">Approve</button>
            <button onclick="decision('${r.sessionId}','reject')">Reject</button>
          </div>
        `;
      });
    });
}

function decision(sessionId, action) {
  fetch("/decision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, action })
  });
}

// ===== STUDENT =====
function startExam() {
  const video = document.getElementById("video");
  const canvas = document.getElementById("canvas");

  navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
    video.srcObject = stream;

    setTimeout(() => {
      const ctx = canvas.getContext("2d");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);

      fetch("/startExam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId })
      })
        .then(res => res.json())
        .then(data => {
          sessionId = data.sessionId;
          document.getElementById("loginBox").style.display = "none";
          document.getElementById("examBox").style.display = "block";

          loadExam();
          monitorVisibility();
          checkStatus();
        });
    }, 1200);
  });
}

function loadExam() {
  fetch("/exam/" + examId)
    .then(res => res.json())
    .then(data => {
      document.getElementById("frame").src = data.formLink;
      timeLeft = data.duration * 60;
      startTimer();
    });
}

function startTimer() {
  timerInterval = setInterval(() => {
    timeLeft--;
    const m = Math.floor(timeLeft / 60);
    const s = timeLeft % 60;
    document.getElementById("timer").innerText = `${m}:${s < 10 ? "0" : ""}${s}`;
  }, 1000);
}

function monitorVisibility() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseExam();
  });
}

function pauseExam() {
  fetch("/pause", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId })
  });

  document.getElementById("resumeBtn").style.display = "block";
  document.getElementById("statusMsg").innerText = "Paused. Waiting for teacher approval...";
}

function requestResume() {
  document.getElementById("statusMsg").innerText = "Resume request sent...";
}

function checkStatus() {
  setInterval(() => {
    fetch("/status/" + sessionId)
      .then(res => res.json())
      .then(data => {
        if (data.status === "active") {
          document.getElementById("resumeBtn").style.display = "none";
          document.getElementById("statusMsg").innerText = "";
        }
        if (data.status === "terminated") {
          alert("Exam terminated by teacher");
          location.reload();
        }
      });
  }, 3000);
}
