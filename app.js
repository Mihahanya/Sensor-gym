(function () {
      "use strict";

      var pages = ["menu", "config", "training", "results", "history", "memory-config", "memory", "memory-editor", "memory-review", "memory-results"];
      var settingsForm = document.getElementById("settings-form");
      var settings = {};
      var tasks = [];
      var currentTask = 0;
      var answer = "";
      var taskStartedAt = 0;
      var countdownFrame = 0;
      var flashTimer = 0;
      var toastTimer = 0;

      function $(id) { return document.getElementById(id); }
      function random(min, max) { return Math.random() * (max - min) + min; }
      function randomInt(min, max) { return Math.floor(random(min, max + 1)); }
      function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

      function showPage(name) {
        pages.forEach(function (page) { $("page-" + page).hidden = page !== name; });
        if (name === "config") resizePreview();
        if (name === "training") resizeTrainingField();
        if (name === "memory-config") updateMemoryPreview();
        window.scrollTo(0, 0);
      }

      function readSettings() {
        var values = {
          steps: Number($("steps").value),
          countMin: Number($("count-min").value),
          countMax: Number($("count-max").value),
          colors: $("colors").value,
          shape: $("shape").value,
          fieldSize: Number($("field-size").value),
          objectMin: Number($("object-size").value),
          objectMax: Number($("object-size").value),
          stroke: Number($("stroke").value) / 10,
          delay: Number($("delay").value)
        };
        if (!Number.isInteger(values.steps) || values.steps < 1 || values.steps > 100) throw new Error("Количество заданий должно быть от 1 до 100.");
        if (!Number.isInteger(values.countMin) || !Number.isInteger(values.countMax) || values.countMin < 1 || values.countMax > 200 || values.countMin > values.countMax) throw new Error("Проверьте диапазон количества объектов.");
        if (!Number.isInteger(values.objectMin) || !Number.isInteger(values.objectMax) || values.objectMin < 2 || values.objectMax > 60 || values.objectMin > values.objectMax) throw new Error("Проверьте диапазон размеров объектов.");
        if (!Number.isFinite(values.delay) || values.delay < 0.1 || values.delay > 10) throw new Error("Переход должен быть от 0,1 до 10 секунд.");
        return values;
      }

      function updateControls() {
        $("field-size-value").textContent = $("field-size").value + "%";
        $("object-size-value").textContent = $("object-size").value + "%";
        $("stroke-value").textContent = (Number($("stroke").value) / 10).toFixed(1) + "%";
        $("stroke-control").hidden = $("shape").value === "circles";
        drawPreview();
      }

      function getPalette(mode) {
        if (mode === "bw") return { background: "#ffffff", colors: ["#151815"] };
        var hue = randomInt(0, 359);
        if (mode === "mono") {
          var dark = Math.random() > 0.5;
          var bgLightness = dark ? randomInt(8, 24) : randomInt(88, 97);
          var shapeLightness = dark ? randomInt(62, 90) : randomInt(18, 42);
          return {
            background: "hsl(" + hue + ", " + randomInt(25, 55) + "%, " + bgLightness + "%)",
            colors: [0, 1, 2, 3].map(function () {
              return "hsl(" + hue + ", " + randomInt(35, 75) + "%, " + clamp(shapeLightness + randomInt(-10, 10), dark ? 55 : 15, dark ? 92 : 45) + "%)";
            })
          };
        }
        return {
          background: randomColor(),
          colors: []
        };
      }

      function randomColor() {
        return "rgb(" + randomInt(0, 255) + ", " + randomInt(0, 255) + ", " + randomInt(0, 255) + ")";
      }

      function makeObjects(count, config) {
        var items = [];
        var palette = getPalette(config.colors);
        for (var i = 0; i < count; i++) {
          var color = config.colors === "random" ? randomColor() : palette.colors[randomInt(0, palette.colors.length - 1)];
          var sizePercent = random(config.objectMin, config.objectMax) / 100;
          var lengthFactor = config.shape === "circles" ? 1 : config.shape === "random" ? 2.5 : 1.8;
          var span = Math.min(0.49, sizePercent * lengthFactor / 2 + config.stroke / 200);
          items.push({
            x: random(span, 1 - span),
            y: random(span, 1 - span),
            size: sizePercent,
            angle: random(0, Math.PI * 2),
            color: color
          });
        }
        return { items: items, palette: palette };
      }

      function drawField(canvas, field, config, count) {
        if (!canvas || !field || !config) return;
        var rect = field.getBoundingClientRect();
        var size = Math.max(1, Math.round(Math.min(rect.width, rect.height)));
        var ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(size * ratio);
        canvas.height = Math.round(size * ratio);
        canvas.style.width = size + "px";
        canvas.style.height = size + "px";
        var context = canvas.getContext("2d");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        var generated = makeObjects(count, config);
        field.style.backgroundColor = generated.palette.background;
        context.clearRect(0, 0, size, size);
        generated.items.forEach(function (item) {
          var cx = item.x * size;
          var cy = item.y * size;
          var dimension = Math.max(4, item.size * size);
          context.strokeStyle = item.color;
          context.fillStyle = item.color;
          if (config.shape === "circles") {
            context.beginPath();
            context.arc(cx, cy, dimension / 2, 0, Math.PI * 2);
            context.fill();
          } else if (config.shape === "long") {
            var lineLength = dimension * 1.8;
            var half = lineLength / 2;
            var dx = Math.cos(item.angle) * half;
            var dy = Math.sin(item.angle) * half;
            context.lineWidth = Math.max(1, size * config.stroke / 100);
            context.lineCap = "round";
            context.beginPath();
            context.moveTo(clamp(cx - dx, 1, size - 1), clamp(cy - dy, 1, size - 1));
            context.lineTo(clamp(cx + dx, 1, size - 1), clamp(cy + dy, 1, size - 1));
            context.stroke();
          } else {
            var segments = randomInt(6, 14);
            var radius = dimension * 1.2;
            var pathX = random(-radius * 0.35, radius * 0.35);
            var pathY = random(-radius * 0.35, radius * 0.35);
            context.lineWidth = Math.max(1, size * config.stroke / 100);
            context.lineCap = "round";
            context.lineJoin = "round";
            context.beginPath();
            context.moveTo(clamp(cx + pathX, 1, size - 1), clamp(cy + pathY, 1, size - 1));
            for (var segment = 0; segment < segments; segment++) {
              var direction = random(0, Math.PI * 2);
              var length = random(dimension * 0.25, dimension * 0.8);
              pathX = clamp(pathX + Math.cos(direction) * length, -radius, radius);
              pathY = clamp(pathY + Math.sin(direction) * length, -radius, radius);
              context.lineTo(clamp(cx + pathX, 1, size - 1), clamp(cy + pathY, 1, size - 1));
            }
            context.stroke();
          }
        });
      }

      function fitField(stage, field, percentage) {
        if (!stage || !field) return;
        var size = Math.floor(Math.min(window.innerWidth, window.innerHeight) * percentage / 100);
        field.style.width = size + "px";
        field.style.height = size + "px";
        if (field.id === "preview-field") {
          var stageSize = Math.max(280, size + 24);
          stage.style.width = stageSize + "px";
          stage.style.height = stageSize + "px";
        }
      }

      function drawPreview() {
        if ($("page-config").hidden) return;
        try {
          settings = readSettings();
          $("settings-note").textContent = "";
          fitField($("preview-stage"), $("preview-field"), settings.fieldSize);
          var count = randomInt(settings.countMin, settings.countMax);
          drawField($("preview-canvas"), $("preview-field"), settings, count);
        } catch (error) {
          $("settings-note").textContent = error.message;
        }
      }

      function resizePreview() {
        if (!$("page-config").hidden) drawPreview();
      }

      function resizeTrainingField() {
        if ($("page-training").hidden || !tasks[currentTask]) return;
        fitField($("training-stage"), $("training-field"), settings.fieldSize);
        drawField($("training-canvas"), $("training-field"), settings, tasks[currentTask].count);
      }

      function showToast(message) {
        $("toast").textContent = message;
        $("toast").hidden = false;
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () { $("toast").hidden = true; }, 3200);
      }

      function startTraining() {
        settings = readSettings();
        tasks = Array.from({ length: settings.steps }, function () {
          return { count: randomInt(settings.countMin, settings.countMax), errors: 0, time: null };
        });
        currentTask = 0;
        answer = "";
        showPage("training");
        renderTask();
      }

      function renderTask() {
        if (currentTask >= tasks.length) {
          finishTraining();
          return;
        }
        $("countdown").hidden = true;
        $("task-counter").innerHTML = "Задание <strong>" + (currentTask + 1) + "</strong> из " + tasks.length;
        $("answer-value").textContent = "";
        $("answer-label").textContent = "Сколько объектов?";
        answer = "";
        resizeTrainingField();
        taskStartedAt = performance.now();
      }

      function submitAnswer() {
        if ($("page-training").hidden || !$("countdown").hidden) return;
        if (!answer) return;
        var task = tasks[currentTask];
        if (Number(answer) === task.count) {
          task.time = (performance.now() - taskStartedAt) / 1000;
          answer = "";
          showCountdown();
        } else {
          task.errors += 1;
          answer = "";
          $("answer-value").textContent = "";
          $("answer-label").textContent = "Не совсем. Попробуйте еще раз";
          window.clearTimeout(flashTimer);
          var oldFlash = document.querySelector(".flash");
          if (oldFlash) oldFlash.remove();
          var flash = document.createElement("div");
          flash.className = "flash";
          document.body.appendChild(flash);
          flashTimer = window.setTimeout(function () { flash.remove(); }, 420);
        }
      }

      function showCountdown() {
        var overlay = $("countdown");
        var value = $("countdown-value");
        var started = performance.now();
        var duration = settings.delay * 1000;
        overlay.hidden = false;
        $("countdown-label").textContent = currentTask === tasks.length - 1 ? "Тренировка завершена" : "Следующее задание";
        function tick(now) {
          var remaining = Math.max(0, duration - (now - started));
          value.textContent = (remaining / 1000).toFixed(2);
          if (remaining > 0) {
            countdownFrame = window.requestAnimationFrame(tick);
          } else {
            currentTask += 1;
            renderTask();
          }
        }
        countdownFrame = window.requestAnimationFrame(tick);
      }

      function finishTraining() {
        window.cancelAnimationFrame(countdownFrame);
        var completedTasks = tasks.filter(function (task) { return task.time !== null; });
        var result = {
          date: new Date().toISOString(),
          settings: settings,
          tasks: tasks.slice(0, Math.min(currentTask + 1, tasks.length)),
          completed: completedTasks.length,
          total: tasks.length
        };
        saveResult(result);
        renderResults(result);
        showPage("results");
      }

      function loadHistory() {
        try {
          var parsed = JSON.parse(localStorage.getItem("schet-training-history") || "[]");
          if (!Array.isArray(parsed)) throw new Error("Некорректный формат истории.");
          return parsed;
        } catch (error) {
          showToast("Не удалось прочитать историю тренировок.");
          return [];
        }
      }

      function saveResult(result) {
        var history = loadHistory();
        history.unshift(result);
        try {
          localStorage.setItem("schet-training-history", JSON.stringify(history.slice(0, 100)));
        } catch (error) {
          showToast("Результат показан, но браузер не смог сохранить его в истории.");
        }
      }

      function summarize(tasksForResults) {
        var groups = {};
        tasksForResults.forEach(function (task) {
          if (!groups[task.count]) groups[task.count] = { count: task.count, times: [], errors: 0, total: 0 };
          groups[task.count].total += 1;
          groups[task.count].errors += task.errors || 0;
          if (typeof task.time === "number") groups[task.count].times.push(task.time);
        });
        return Object.keys(groups).map(function (key) {
          var group = groups[key];
          var mean = group.times.length ? group.times.reduce(function (a, b) { return a + b; }, 0) / group.times.length : null;
          var deviation = mean === null ? null : Math.sqrt(group.times.reduce(function (sum, time) { return sum + Math.pow(time - mean, 2); }, 0) / group.times.length);
          return { count: group.count, mean: mean, deviation: deviation, errors: group.errors, correct: group.times.length, total: group.total };
        }).sort(function (a, b) { return a.count - b.count; });
      }

      function renderResults(result) {
        var groups = summarize(result.tasks || []);
        var correctTasks = (result.tasks || []).filter(function (task) { return typeof task.time === "number"; });
        var totalErrors = (result.tasks || []).reduce(function (sum, task) { return sum + (task.errors || 0); }, 0);
        var avgTime = correctTasks.length ? correctTasks.reduce(function (sum, task) { return sum + task.time; }, 0) / correctTasks.length : 0;
        $("results-summary").innerHTML =
          '<div class="metric"><span>Верных ответов</span><strong>' + correctTasks.length + ' / ' + result.total + '</strong></div>' +
          '<div class="metric"><span>Среднее время ответа</span><strong>' + (correctTasks.length ? avgTime.toFixed(2) + ' сек' : "—") + '</strong></div>' +
          '<div class="metric"><span>Ошибок</span><strong>' + totalErrors + '</strong></div>';
        var maxTime = Math.max.apply(null, groups.map(function (g) { return (g.mean || 0) + (g.deviation || 0); }).concat([0.01]));
        $("results-chart").innerHTML = "";
        groups.forEach(function (group) {
          var scale = 200 / maxTime;
          var sdHeight = group.deviation === null ? 0 : Math.max(2, group.deviation * scale);
          var meanHeight = group.mean === null ? 0 : Math.max(2, group.mean * scale);
          var column = document.createElement("div");
          column.className = "chart-col";
          column.innerHTML = '<div class="chart-value">' + (group.mean === null ? "—" : group.mean.toFixed(2) + "с") + '</div>' +
            '<div class="bar-zone"><div class="bar-stack" style="height:' + Math.min(210, meanHeight + sdHeight) + 'px" title="Среднее ' + (group.mean === null ? "нет данных" : group.mean.toFixed(2) + " сек") + '; отклонение ' + (group.deviation === null ? "нет данных" : group.deviation.toFixed(2) + " сек") + '">' +
            '<div class="bar-mean" style="height:' + (group.mean === null ? 0 : Math.min(210, meanHeight)) + 'px"></div></div></div><div class="chart-label">' + group.count + '</div>';
          $("results-chart").appendChild(column);
        });
        $("results-table").innerHTML = groups.map(function (group) {
          return "<tr><td>" + group.count + "</td><td>" + (group.mean === null ? "—" : group.mean.toFixed(2) + " сек") + "</td><td>" +
            (group.deviation === null ? "—" : "± " + group.deviation.toFixed(2) + " сек") + "</td><td>" + group.errors + "</td><td>" + group.correct + " / " + group.total + "</td></tr>";
        }).join("");
      }

      function renderHistory() {
        var history = loadHistory();
        var list = $("history-list");
        if (!history.length) {
          list.innerHTML = '<div class="empty-state">Здесь появятся завершенные тренировки.<br>Результаты сохраняются только в этом браузере.</div>';
          return;
        }
        list.innerHTML = history.map(function (entry, index) {
          var date = new Date(entry.date);
          var dateText = Number.isNaN(date.getTime()) ? "Дата неизвестна" : date.toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" });
          var correct = (entry.tasks || []).filter(function (task) { return typeof task.time === "number"; }).length;
          var errors = (entry.tasks || []).reduce(function (sum, task) { return sum + (task.errors || 0); }, 0);
          return '<article class="history-item"><div><strong>' + dateText + '</strong><span>' + (entry.total || 0) + ' заданий · верно ' + correct + ' · ошибок ' + errors + '</span></div>' +
            '<button class="button secondary history-open" data-index="' + index + '">Результаты</button></article>';
        }).join("");
        list.querySelectorAll(".history-open").forEach(function (button) {
          button.addEventListener("click", function () {
            var entry = history[Number(button.dataset.index)];
            renderResults(entry);
            showPage("results");
          });
        });
      }

      var memorySettings = {};
      var memoryTargets = [];
      var memoryTargetBackgrounds = [];
      var memoryReconstruction = [];
      var memoryReconstructionBackgrounds = [];
      var memoryResults = [];
      var memoryStep = 0;
      var memoryStartedAt = 0;
      var currentMemorySeconds = 0;
      var reconstructionStartedAt = 0;
      var reconstructionSeconds = 0;
      var selectedShape = null;
      var selectedBackgroundField = null;
      var selectedTool = "";
      var draggedShape = null;
      var colorModel = "rgb";
      var colorNames = window.COLOR_NAMES || [];

      function readMemorySettings() {
        var result = {
          steps: Number($("memory-steps").value),
          fields: Number($("memory-fields").value),
          objects: Number($("memory-objects").value),
          palette: $("memory-palette").value,
          widthMin: Number($("memory-width-min").value),
          widthMax: Number($("memory-width-max").value),
          heightMin: Number($("memory-height-min").value),
          heightMax: Number($("memory-height-max").value)
        };
        if (!Number.isInteger(result.steps) || result.steps < 1 || result.steps > 30) throw new Error("Число шагов должно быть от 1 до 30.");
        if (!Number.isInteger(result.fields) || result.fields < 1 || result.fields > 6) throw new Error("Число полей должно быть от 1 до 6.");
        if (!Number.isInteger(result.objects) || result.objects < 1 || result.objects > 20) throw new Error("Число фигур должно быть от 1 до 20.");
        if (![result.widthMin, result.widthMax, result.heightMin, result.heightMax].every(Number.isInteger) ||
            result.widthMin < 15 || result.widthMax > 70 || result.heightMin < 15 || result.heightMax > 70 ||
            result.widthMin > result.widthMax || result.heightMin > result.heightMax) {
          throw new Error("Размеры фигур должны быть в диапазоне 15–70%, проверьте границы.");
        }
        return result;
      }

      function randomHex() {
        return "#" + randomInt(0, 0xffffff).toString(16).padStart(6, "0");
      }

      function memoryColor(palette) {
        if (palette === "bw") return "rgba(0, 0, 0, 0.48)";
        if (palette === "mono") {
          var gray = randomInt(0, 255).toString(16).padStart(2, "0");
          return "#" + gray + gray + gray;
        }
        return randomHex();
      }

      function memoryBackground(palette) {
        if (palette === "bw") return "#ffffff";
        if (palette === "mono") {
          var gray = randomInt(0, 255).toString(16).padStart(2, "0");
          return "#" + gray + gray + gray;
        }
        return randomHex();
      }

      function makeMemoryFields() {
        var types = ["ellipse", "rect", "triangle"];
        return Array.from({ length: memorySettings.fields }, function () {
          return Array.from({ length: memorySettings.objects }, function () {
            var width = random(memorySettings.widthMin, memorySettings.widthMax) / 100;
            var height = random(memorySettings.heightMin, memorySettings.heightMax) / 100;
            var rotation = randomInt(0, 359);
            var angle = rotation * Math.PI / 180;
            var xExtent = Math.min(0.49, Math.abs(Math.cos(angle)) * width / 2 + Math.abs(Math.sin(angle)) * height / 2);
            var yExtent = Math.min(0.49, Math.abs(Math.sin(angle)) * width / 2 + Math.abs(Math.cos(angle)) * height / 2);
            return {
              type: types[randomInt(0, types.length - 1)],
              x: random(xExtent, 1 - xExtent),
              y: random(yExtent, 1 - yExtent),
              width: width,
              height: height,
              rotation: rotation,
              color: memoryColor(memorySettings.palette)
            };
          });
        });
      }

      function makeMemoryCanvas(card, index, mode, items) {
        var article = document.createElement("article");
        article.className = "memory-board-card";
        var title = document.createElement("h3");
        title.textContent = "Поле " + (index + 1) + (mode === "target" ? " · исходное" : mode === "rebuild" || mode === "editor" ? " · ваше" : " · контуры");
        var board = document.createElement("div");
        board.className = "memory-board" + (mode === "editor" ? " editor-board" : "");
        var canvas = document.createElement("canvas");
        canvas.dataset.fieldIndex = index;
        canvas.dataset.mode = mode;
        board.appendChild(canvas);
        article.appendChild(title);
        article.appendChild(board);
        if (mode === "editor") {
          var backgroundButton = document.createElement("button");
          backgroundButton.type = "button";
          backgroundButton.className = "button secondary memory-bg-select";
          backgroundButton.textContent = "Фон поля";
          backgroundButton.addEventListener("click", function () {
            selectedShape = null;
            selectedBackgroundField = null;
            selectedBackgroundField = index;
            updateEditorControls();
          });
          article.appendChild(backgroundButton);
        }
        card.appendChild(article);
        var background = mode === "target" ? memoryTargetBackgrounds[index] :
          mode === "editor" ? memoryReconstructionBackgrounds[index] : "#ffffff";
        drawMemoryCanvas(canvas, items, mode, background);
        return canvas;
      }

      function drawShape(context, shape, size, mode, selected) {
        context.save();
        context.translate(shape.x * size, shape.y * size);
        context.rotate((shape.rotation || 0) * Math.PI / 180);
        var width = Math.max(5, shape.width * size);
        var height = Math.max(5, shape.height * size);
        context.beginPath();
        if (shape.type === "ellipse") {
          context.ellipse(0, 0, width / 2, height / 2, 0, 0, Math.PI * 2);
        } else if (shape.type === "rect") {
          context.rect(-width / 2, -height / 2, width, height);
        } else {
          context.moveTo(0, -height / 2);
          context.lineTo(width / 2, height / 2);
          context.lineTo(-width / 2, height / 2);
          context.closePath();
        }
        if (mode === "outline-target" || mode === "outline-rebuild") {
          context.strokeStyle = mode === "outline-target" ? "#222" : "#888";
          context.lineWidth = Math.max(1.5, size / 160);
          context.setLineDash(mode === "outline-target" ? [5, 3] : []);
          context.stroke();
        } else {
          context.fillStyle = shape.color;
          context.fill();
          if (selected) {
            context.strokeStyle = "#111";
            context.lineWidth = 2;
            context.stroke();
          }
        }
        context.restore();
      }

      function drawMemoryCanvas(canvas, items, mode, background) {
        if (!canvas) return;
        var rect = canvas.getBoundingClientRect();
        var size = Math.max(1, Math.round(Math.min(rect.width || 320, rect.height || 320)));
        var ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(size * ratio);
        canvas.height = Math.round(size * ratio);
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        var context = canvas.getContext("2d");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, size, size);
        context.fillStyle = mode === "outline" ? "#fff" : background || "#fff";
        context.fillRect(0, 0, size, size);
        (items || []).forEach(function (shape, index) {
          if (mode === "overlay") {
            drawShape(context, shape, size, "outline-target", false);
          } else {
            drawShape(context, shape, size, mode, selectedShape && selectedShape.field === Number(canvas.dataset.fieldIndex) && selectedShape.index === index);
          }
        });
      }

      function createFieldGrid(container, fields, mode) {
        container.innerHTML = "";
        fields.forEach(function (items, index) {
          var canvas = makeMemoryCanvas(container, index, mode, items);
          if (mode === "editor") attachEditorCanvas(canvas);
        });
      }

      function beginMemoryStep() {
        memoryTargets = makeMemoryFields();
        memoryTargetBackgrounds = Array.from({ length: memorySettings.fields }, function () { return memoryBackground(memorySettings.palette); });
        memoryReconstruction = memoryTargets.map(function () { return []; });
        memoryReconstructionBackgrounds = memoryTargets.map(function () { return "#ffffff"; });
        $("memory-step-counter").textContent = "Шаг " + (memoryStep + 1) + " / " + memorySettings.steps;
        showPage("memory");
        createFieldGrid($("memory-target-fields"), memoryTargets, "target");
        memoryStartedAt = performance.now();
      }

      function startMemoryTraining() {
        memorySettings = readMemorySettings();
        memoryStep = 0;
        memoryResults = [];
        beginMemoryStep();
      }

      function updateMemoryPreview() {
        if ($("page-memory-config").hidden) return;
        try {
          memorySettings = readMemorySettings();
          $("memory-settings-note").textContent = "";
          var fields = makeMemoryFields();
          drawMemoryCanvas($("memory-preview-canvas"), fields[0], "target", memoryBackground(memorySettings.palette));
        } catch (error) {
          $("memory-settings-note").textContent = error.message;
        }
      }

      function beginReconstruction() {
        currentMemorySeconds = (performance.now() - memoryStartedAt) / 1000;
        selectedShape = null;
        selectedBackgroundField = null;
        selectedTool = "";
        $("editor-step-counter").textContent = "Шаг " + (memoryStep + 1) + " / " + memorySettings.steps;
        $("editor-count").textContent = "Выберите фигуру";
        document.querySelectorAll(".shape-tool").forEach(function (button) { button.classList.remove("active"); });
        showPage("memory-editor");
        createFieldGrid($("memory-editor-fields"), memoryReconstruction, "editor");
        updateEditorControls();
        reconstructionStartedAt = performance.now();
      }

      function hexToRgb(hex) {
        var value = String(hex).replace("#", "");
        if (value.length === 3) value = value.split("").map(function (char) { return char + char; }).join("");
        var number = parseInt(value, 16);
        return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
      }

      function rgbToHex(rgb) {
        return "#" + [rgb.r, rgb.g, rgb.b].map(function (value) {
          return Math.round(clamp(value, 0, 255)).toString(16).padStart(2, "0");
        }).join("");
      }

      function rgbToHsl(rgb) {
        var r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0;
        var l = (max + min) / 2;
        if (max !== min) {
          var delta = max - min;
          s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
          if (max === r) h = (g - b) / delta + (g < b ? 6 : 0);
          else if (max === g) h = (b - r) / delta + 2;
          else h = (r - g) / delta + 4;
          h *= 60;
        }
        return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
      }

      function hslToRgb(h, s, l) {
        s /= 100; l /= 100;
        var chroma = (1 - Math.abs(2 * l - 1)) * s;
        var x = chroma * (1 - Math.abs((h / 60) % 2 - 1));
        var m = l - chroma / 2;
        var rgb = h < 60 ? [chroma, x, 0] : h < 120 ? [x, chroma, 0] : h < 180 ? [0, chroma, x] :
          h < 240 ? [0, x, chroma] : h < 300 ? [x, 0, chroma] : [chroma, 0, x];
        return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
      }

      function rgbToHsv(rgb) {
        var r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min, h = 0;
        if (delta) {
          if (max === r) h = 60 * (((g - b) / delta) % 6);
          else if (max === g) h = 60 * ((b - r) / delta + 2);
          else h = 60 * ((r - g) / delta + 4);
        }
        if (h < 0) h += 360;
        return [Math.round(h), Math.round(max ? delta / max * 100 : 0), Math.round(max * 100)];
      }

      function hsvToRgb(h, s, v) {
        s /= 100; v /= 100;
        var chroma = v * s;
        var x = chroma * (1 - Math.abs((h / 60) % 2 - 1));
        var m = v - chroma;
        var rgb = h < 60 ? [chroma, x, 0] : h < 120 ? [x, chroma, 0] : h < 180 ? [0, chroma, x] :
          h < 240 ? [0, x, chroma] : h < 300 ? [x, 0, chroma] : [chroma, 0, x];
        return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
      }

      function colorChannels(hex, model) {
        var rgb = hexToRgb(hex);
        if (model === "hsl") return rgbToHsl(rgb);
        if (model === "hsv") return rgbToHsv(rgb);
        return [rgb.r, rgb.g, rgb.b];
      }

      function channelsToHex(values, model) {
        if (model === "hsl") return rgbToHex(hslToRgb(values[0], values[1], values[2]));
        if (model === "hsv") return rgbToHex(hsvToRgb(values[0], values[1], values[2]));
        return rgbToHex({ r: values[0], g: values[1], b: values[2] });
      }

      function namedColor(hex) {
        var color = hexToRgb(hex);
        var nearest = null, nearestDistance = Infinity;
        colorNames.forEach(function (entry) {
          var sample = hexToRgb(entry[1]);
          var distance = deltaE2000(rgbToLab(color), rgbToLab(sample));
          if (distance < nearestDistance) {
            nearest = entry[0];
            nearestDistance = distance;
          }
        });
        return nearest || hex.toUpperCase();
      }

      function currentShape() {
        if (!selectedShape) return null;
        return memoryReconstruction[selectedShape.field][selectedShape.index] || null;
      }

      function updateEditorControls() {
        var shape = currentShape();
        var editingBackground = selectedBackgroundField !== null;
        var disabled = !shape && !editingBackground;
        $("color-model").disabled = disabled || memorySettings.palette === "bw";
        $("editor-color").disabled = disabled || memorySettings.palette === "bw";
        $("shape-width").disabled = !shape;
        $("shape-height").disabled = !shape;
        $("shape-rotation").disabled = !shape;
        $("remove-shape").disabled = !shape;
        $("color-sliders").replaceChildren();
        if (!shape) {
          if (!editingBackground) {
            $("editor-selection").textContent = "Выберите тип фигуры и нажмите на поле";
            $("color-preview").style.backgroundColor = "#888";
            $("color-name").textContent = "Выберите фигуру";
            return;
          }
          $("editor-selection").textContent = "Фон · поле " + (selectedBackgroundField + 1);
        } else {
          $("editor-selection").textContent = "Поле " + (selectedShape.field + 1) + " · фигура " + (selectedShape.index + 1);
          $("shape-width").value = Math.round(shape.width * 100);
          $("shape-width-value").textContent = Math.round(shape.width * 100) + "%";
          $("shape-height").value = Math.round(shape.height * 100);
          $("shape-height-value").textContent = Math.round(shape.height * 100) + "%";
          $("shape-rotation").value = Math.round(shape.rotation || 0);
          $("shape-rotation-value").textContent = Math.round(shape.rotation || 0) + "°";
        }
        var currentColor = shape ? shape.color : memoryReconstructionBackgrounds[selectedBackgroundField];
        var hex = currentColor.indexOf("rgba") === 0 ? "#000000" : rgbToHex(hexToRgb(currentColor.slice(0, 7)));
        $("editor-color").value = hex;
        $("color-preview").style.backgroundColor = currentColor;
        $("color-name").textContent = namedColor(hex);
        if (memorySettings.palette === "bw") return;
        var labels = colorModel === "rgb" ? ["R", "G", "B"] : ["H", "S", colorModel === "hsl" ? "L" : "V"];
        var maxima = colorModel === "rgb" ? [255, 255, 255] : [359, 100, 100];
        var values = colorChannels(hex, colorModel);
        labels.forEach(function (label, index) {
          var row = document.createElement("label");
          row.className = "color-slider";
          row.innerHTML = "<span>" + label + "</span><input type=\"range\" min=\"0\" max=\"" + maxima[index] + "\" value=\"" + values[index] + "\" data-channel=\"" + index + "\"><output>" + values[index] + "</output>";
          var slider = row.querySelector("input");
          slider.addEventListener("input", function () {
            var channels = Array.from($("color-sliders").querySelectorAll("input")).map(function (input) { return Number(input.value); });
            setSelectedColor(channelsToHex(channels, colorModel));
            row.querySelector("output").textContent = slider.value;
            $("editor-color").value = rgbToHex(hexToRgb(channelsToHex(channels, colorModel)));
            $("color-preview").style.backgroundColor = channelsToHex(channels, colorModel);
            $("color-name").textContent = namedColor(channelsToHex(channels, colorModel));
            renderEditorFields();
          });
          $("color-sliders").appendChild(row);
        });
      }

      function setSelectedColor(color) {
        var shape = currentShape();
        if (shape) shape.color = color;
        else if (selectedBackgroundField !== null) memoryReconstructionBackgrounds[selectedBackgroundField] = color;
      }

      function renderEditorFields() {
        $("memory-editor-fields").querySelectorAll("canvas").forEach(function (canvas) {
          var field = Number(canvas.dataset.fieldIndex);
          drawMemoryCanvas(canvas, memoryReconstruction[field], "editor", memoryReconstructionBackgrounds[field]);
        });
        $("editor-count").textContent = memoryReconstruction.reduce(function (sum, field) { return sum + field.length; }, 0) + " / " + (memorySettings.fields * memorySettings.objects) + " фигур";
      }

      function hitTest(field, x, y) {
        var items = memoryReconstruction[field];
        for (var index = items.length - 1; index >= 0; index--) {
          var shape = items[index];
          var distance = Math.hypot(shape.x - x, shape.y - y);
          if (distance <= Math.max(Math.hypot(shape.width, shape.height) * 0.55, 0.035)) return index;
        }
        return -1;
      }

      function attachEditorCanvas(canvas) {
        canvas.addEventListener("pointerdown", function (event) {
          var field = Number(canvas.dataset.fieldIndex);
          var rect = canvas.getBoundingClientRect();
          var x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
          var y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
          var hit = hitTest(field, x, y);
          if (hit >= 0) {
            selectedShape = { field: field, index: hit };
            selectedBackgroundField = null;
            selectedTool = "";
            draggedShape = currentShape();
            canvas.setPointerCapture(event.pointerId);
            updateEditorControls();
            renderEditorFields();
            moveDraggedShape(canvas, event);
            return;
          }
          if (!selectedTool) {
            selectedShape = null;
            selectedBackgroundField = null;
            updateEditorControls();
            renderEditorFields();
            return;
          }
          if (memoryReconstruction[field].length >= memorySettings.objects) {
            showToast("На этом поле уже есть все фигуры.");
            return;
          }
          var shape = {
            type: selectedTool, x: x, y: y,
            width: Number($("shape-width").value) / 100,
            height: Number($("shape-height").value) / 100,
            rotation: Number($("shape-rotation").value),
            color: memorySettings.palette === "bw" ? "rgba(0, 0, 0, 0.48)" :
              memorySettings.palette === "mono" ? "#777777" : $("editor-color").value
          };
          memoryReconstruction[field].push(shape);
          selectedShape = { field: field, index: memoryReconstruction[field].length - 1 };
          selectedBackgroundField = null;
          selectedTool = "";
          draggedShape = shape;
          canvas.setPointerCapture(event.pointerId);
          document.querySelectorAll(".shape-tool").forEach(function (button) { button.classList.remove("active"); });
          updateEditorControls();
          renderEditorFields();
        });
        canvas.addEventListener("pointermove", function (event) {
          if (draggedShape) moveDraggedShape(canvas, event);
        });
        canvas.addEventListener("pointerup", function () { draggedShape = null; });
        canvas.addEventListener("pointercancel", function () { draggedShape = null; });
      }

      function moveDraggedShape(canvas, event) {
        if (!draggedShape) return;
        var rect = canvas.getBoundingClientRect();
        draggedShape.x = clamp((event.clientX - rect.left) / rect.width, 0.025, 0.975);
        draggedShape.y = clamp((event.clientY - rect.top) / rect.height, 0.025, 0.975);
        renderEditorFields();
      }

      function shapeAtPoint(items, x, y) {
        var best = -1, distance = Infinity;
        items.forEach(function (shape, index) {
          var candidate = Math.hypot(shape.x - x, shape.y - y);
          if (candidate < distance) { distance = candidate; best = index; }
        });
        return best >= 0 && distance <= Math.max(Math.hypot(items[best].width, items[best].height) * 0.55, 0.035) ? best : -1;
      }

      function matchShapes(targets, reconstructions) {
        var n = targets.length;
        if (!n) return [];
        var cost = targets.map(function (target) {
          return reconstructions.map(function (reconstructed) {
            var geometry = compareShapeGeometry(target, reconstructed);
            return Math.hypot(target.x - reconstructed.x, target.y - reconstructed.y) +
              geometry.dimensionError * 0.35 +
              geometry.rotationError * 0.2 +
              (target.type === reconstructed.type ? 0 : 0.3);
          });
        });
        var u = Array(n + 1).fill(0), v = Array(n + 1).fill(0);
        var p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
        for (var i = 1; i <= n; i++) {
          p[0] = i;
          var j0 = 0;
          var minv = Array(n + 1).fill(Infinity);
          var used = Array(n + 1).fill(false);
          do {
            used[j0] = true;
            var i0 = p[j0], delta = Infinity, j1 = 0;
            for (var j = 1; j <= n; j++) {
              if (!used[j]) {
                var cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
                if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
                if (minv[j] < delta) { delta = minv[j]; j1 = j; }
              }
            }
            for (var k = 0; k <= n; k++) {
              if (used[k]) { u[p[k]] += delta; v[k] -= delta; }
              else minv[k] -= delta;
            }
            j0 = j1;
          } while (p[j0] !== 0);
          do {
            var jPrev = way[j0];
            p[j0] = p[jPrev];
            j0 = jPrev;
          } while (j0 !== 0);
        }
        var pairs = Array(n);
        for (var col = 1; col <= n; col++) pairs[p[col] - 1] = col - 1;
        return pairs;
      }

      function angleDistance(a, b) {
        var difference = Math.abs((a || 0) - (b || 0)) % 360;
        return Math.min(difference, 360 - difference);
      }

      function angleDistanceByPeriod(a, b, period) {
        var difference = Math.abs((a || 0) - (b || 0)) % period;
        return Math.min(difference, period - difference);
      }

      function compareShapeGeometry(target, reconstructed) {
        var directDimensions = Math.abs(Math.log(target.width / reconstructed.width)) +
          Math.abs(Math.log(target.height / reconstructed.height));
        var triangleSymmetry = target.type === "triangle" && reconstructed.type === "triangle" &&
          Math.abs(target.width / target.height - 2 / Math.sqrt(3)) < 0.08 &&
          Math.abs(reconstructed.width / reconstructed.height - 2 / Math.sqrt(3)) < 0.08;
        var directRotation = target.type === "triangle"
          ? angleDistanceByPeriod(target.rotation, reconstructed.rotation, triangleSymmetry ? 120 : 360)
          : angleDistanceByPeriod(target.rotation, reconstructed.rotation, 180);
        var ellipseAnisotropy = target.type === "ellipse"
          ? clamp(Math.abs(Math.log(target.width / target.height)) / 0.7, 0, 1)
          : 1;
        var best = { dimensionError: directDimensions, rotationError: directRotation / 45 * ellipseAnisotropy };

        if ((target.type === "ellipse" || target.type === "rect") &&
            (reconstructed.type === "ellipse" || reconstructed.type === "rect")) {
          var swappedDimensions = Math.abs(Math.log(target.width / reconstructed.height)) +
            Math.abs(Math.log(target.height / reconstructed.width));
          var swappedRotation = angleDistanceByPeriod(target.rotation, reconstructed.rotation + 90, 180);
          if (swappedDimensions + swappedRotation / 45 < best.dimensionError + best.rotationError) {
            best = { dimensionError: swappedDimensions, rotationError: swappedRotation / 45 };
          }
        }
        return best;
      }

      function gaussianScore(error, tolerance) {
        return Math.exp(-0.5 * Math.pow(error / tolerance, 2));
      }

      function shapeCompositionScore(target, reconstructed) {
        var geometry = compareShapeGeometry(target, reconstructed);
        var positionError = Math.hypot(target.x - reconstructed.x, target.y - reconstructed.y);
        var positionScore = gaussianScore(positionError, 0.16);
        var dimensionScore = gaussianScore(geometry.dimensionError, 0.55);
        var rotationScore = gaussianScore(geometry.rotationError, 0.8);
        var typeScore = target.type === reconstructed.type ? 1 : 0.25;
        return (positionScore * 0.45 + dimensionScore * 0.35 + typeScore * 0.12 + rotationScore * 0.08) * 100;
      }

      function arrangementScore(targets, reconstructions, pairs) {
        var scores = [];
        for (var first = 0; first < targets.length; first++) {
          for (var second = first + 1; second < targets.length; second++) {
            var targetDistance = Math.hypot(targets[first].x - targets[second].x, targets[first].y - targets[second].y);
            var rebuiltFirst = reconstructions[pairs[first]];
            var rebuiltSecond = reconstructions[pairs[second]];
            var rebuiltDistance = Math.hypot(rebuiltFirst.x - rebuiltSecond.x, rebuiltFirst.y - rebuiltSecond.y);
            scores.push(gaussianScore(Math.abs(targetDistance - rebuiltDistance), 0.16));
          }
        }
        return scores.length ? average(scores) : null;
      }

      function evaluateReconstruction() {
        var colorScores = [], compositionScores = [], matches = [];
        memoryTargets.forEach(function (targets, fieldIndex) {
          var rebuilt = memoryReconstruction[fieldIndex];
          var pairs = matchShapes(targets, rebuilt);
          matches.push(pairs);
          var objectColorScores = [];
          var fieldCompositionScores = [];
          targets.forEach(function (target, index) {
            var reconstruction = rebuilt[pairs[index]];
            fieldCompositionScores.push(shapeCompositionScore(target, reconstruction));
            if (memorySettings.palette !== "bw") {
              objectColorScores.push(colorMatchScore(target.color, reconstruction.color));
            }
          });
          var fieldShapeScore = average(fieldCompositionScores);
          var fieldArrangementScore = arrangementScore(targets, rebuilt, pairs);
          compositionScores.push(fieldArrangementScore === null
            ? fieldShapeScore
            : fieldShapeScore * 0.8 + fieldArrangementScore * 100 * 0.2);
          if (memorySettings.palette !== "bw") {
            colorScores.push(average(objectColorScores) * 0.5 +
              colorMatchScore(memoryTargetBackgrounds[fieldIndex], memoryReconstructionBackgrounds[fieldIndex]) * 0.5);
          }
        });
        return {
          memorySeconds: currentMemorySeconds,
          reconstructionSeconds: reconstructionSeconds,
          colorAccuracy: colorScores.length ? average(colorScores) : null,
          compositionAccuracy: average(compositionScores),
          matches: matches,
          targets: memoryTargets.map(function (field) { return field.map(function (shape) { return Object.assign({}, shape); }); }),
          reconstructions: memoryReconstruction.map(function (field) { return field.map(function (shape) { return Object.assign({}, shape); }); }),
          targetBackgrounds: memoryTargetBackgrounds.slice(),
          reconstructionBackgrounds: memoryReconstructionBackgrounds.slice()
        };
      }

      function colorMatchScore(first, second) {
        var difference = deltaE2000(rgbToLab(hexToRgb(first)), rgbToLab(hexToRgb(second)));
        return 100 * Math.exp(-difference / 35);
      }

      function rgbToLab(rgb) {
        function linearize(value) {
          value /= 255;
          return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
        }
        var r = linearize(rgb.r), g = linearize(rgb.g), b = linearize(rgb.b);
        var x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
        var y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750);
        var z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883;
        function transform(value) {
          return value > 0.008856451679 ? Math.pow(value, 1 / 3) : value / 0.1284185493 + 0.1379310345;
        }
        var fx = transform(x), fy = transform(y), fz = transform(z);
        return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
      }

      function deltaE2000(first, second) {
        var radians = Math.PI / 180;
        var c1 = Math.hypot(first.a, first.b), c2 = Math.hypot(second.a, second.b);
        var meanC = (c1 + c2) / 2;
        var g = 0.5 * (1 - Math.sqrt(Math.pow(meanC, 7) / (Math.pow(meanC, 7) + Math.pow(25, 7))));
        var a1 = (1 + g) * first.a, a2 = (1 + g) * second.a;
        var adjustedC1 = Math.hypot(a1, first.b), adjustedC2 = Math.hypot(a2, second.b);
        function hue(a, b) {
          if (a === 0 && b === 0) return 0;
          var result = Math.atan2(b, a) / radians;
          return result < 0 ? result + 360 : result;
        }
        var h1 = hue(a1, first.b), h2 = hue(a2, second.b);
        var deltaL = second.l - first.l;
        var deltaC = adjustedC2 - adjustedC1;
        var deltaHue = 0;
        if (adjustedC1 * adjustedC2 !== 0) {
          deltaHue = h2 - h1;
          if (deltaHue > 180) deltaHue -= 360;
          else if (deltaHue < -180) deltaHue += 360;
        }
        var deltaH = 2 * Math.sqrt(adjustedC1 * adjustedC2) * Math.sin(deltaHue * radians / 2);
        var meanL = (first.l + second.l) / 2;
        var meanAdjustedC = (adjustedC1 + adjustedC2) / 2;
        var meanHue = h1 + h2;
        if (adjustedC1 * adjustedC2 === 0) meanHue = h1 + h2;
        else if (Math.abs(h1 - h2) <= 180) meanHue /= 2;
        else if (h1 + h2 < 360) meanHue = (h1 + h2 + 360) / 2;
        else meanHue = (h1 + h2 - 360) / 2;
        var t = 1 - 0.17 * Math.cos((meanHue - 30) * radians) +
          0.24 * Math.cos(2 * meanHue * radians) +
          0.32 * Math.cos((3 * meanHue + 6) * radians) -
          0.20 * Math.cos((4 * meanHue - 63) * radians);
        var lightnessTerm = meanL - 50;
        var sL = 1 + 0.015 * lightnessTerm * lightnessTerm / Math.sqrt(20 + lightnessTerm * lightnessTerm);
        var sC = 1 + 0.045 * meanAdjustedC;
        var sH = 1 + 0.015 * meanAdjustedC * t;
        var rotation = 30 * Math.exp(-Math.pow((meanHue - 275) / 25, 2));
        var rC = 2 * Math.sqrt(Math.pow(meanAdjustedC, 7) / (Math.pow(meanAdjustedC, 7) + Math.pow(25, 7)));
        var rT = -Math.sin(2 * rotation * radians) * rC;
        var l = deltaL / sL, c = deltaC / sC, h = deltaH / sH;
        return Math.sqrt(Math.max(0, l * l + c * c + h * h + rT * c * h));
      }

      function average(values) {
        return values.length ? values.reduce(function (sum, value) { return sum + value; }, 0) / values.length : null;
      }

      function percent(value) {
        return value === null ? "—" : Math.round(value) + "%";
      }

      function metricMarkup(label, value) {
        return '<div class="metric"><span>' + label + '</span><strong>' + value + '</strong></div>';
      }

      function submitReconstruction() {
        var expected = memorySettings.objects;
        var incomplete = memoryReconstruction.findIndex(function (field) { return field.length !== expected; });
        if (incomplete >= 0) {
          showToast("Добавьте " + expected + " фигур на каждое поле. Поле " + (incomplete + 1) + " заполнено на " + memoryReconstruction[incomplete].length + ".");
          return;
        }
        reconstructionSeconds = (performance.now() - reconstructionStartedAt) / 1000;
        memoryResults[memoryStep] = evaluateReconstruction();
        selectedShape = null;
        showPage("memory-review");
        renderMemoryReview(memoryResults[memoryStep]);
      }

      function renderMemoryReview(result) {
        $("review-step-counter").textContent = "Шаг " + (memoryStep + 1) + " / " + memorySettings.steps;
        var container = $("memory-review-fields");
        container.innerHTML = "";
        result.targets.forEach(function (targets, fieldIndex) {
          var group = document.createElement("div");
          group.className = "review-field-group";
          var row = document.createElement("div");
          row.className = "review-field-row";
          var originalCard = document.createElement("article");
          originalCard.className = "memory-board-card";
          var originalTitle = document.createElement("h3");
          originalTitle.textContent = "Исходное · поле " + (fieldIndex + 1);
          var originalBoard = document.createElement("div");
          originalBoard.className = "memory-board review-original";
          var originalCanvas = document.createElement("canvas");
          originalCanvas.dataset.fieldIndex = fieldIndex;
          originalBoard.appendChild(originalCanvas);
          originalCard.append(originalTitle, originalBoard);
          var rebuildCard = document.createElement("article");
          rebuildCard.className = "memory-board-card";
          var rebuildTitle = document.createElement("h3");
          rebuildTitle.textContent = "Восстановленное";
          var rebuildBoard = document.createElement("div");
          rebuildBoard.className = "memory-board";
          var rebuildCanvas = document.createElement("canvas");
          rebuildBoard.appendChild(rebuildCanvas);
          rebuildCard.append(rebuildTitle, rebuildBoard);
          var overlayCard = document.createElement("article");
          overlayCard.className = "memory-board-card";
          var overlayTitle = document.createElement("h3");
          overlayTitle.textContent = "Контуры: исходное / ваше";
          var overlayBoard = document.createElement("div");
          overlayBoard.className = "memory-board";
          var overlayCanvas = document.createElement("canvas");
          overlayBoard.appendChild(overlayCanvas);
          overlayCard.append(overlayTitle, overlayBoard);
          row.append(originalCard, rebuildCard, overlayCard);
          group.appendChild(row);
          container.appendChild(group);
          drawMemoryCanvas(originalCanvas, targets, "review-target", result.targetBackgrounds[fieldIndex]);
          drawMemoryCanvas(rebuildCanvas, result.reconstructions[fieldIndex], "review-rebuild", result.reconstructionBackgrounds[fieldIndex]);
          drawOverlay(overlayCanvas, targets, result.reconstructions[fieldIndex]);
          originalCanvas.addEventListener("click", function (event) { inspectOriginalShape(event, originalCanvas, result); });
        });
        $("review-step-stats").innerHTML =
          '<div class="review-stats">' +
          metricMarkup("Запоминание", result.memorySeconds.toFixed(1) + " сек") +
          metricMarkup("Восстановление", result.reconstructionSeconds.toFixed(1) + " сек") +
          metricMarkup("Цвет", percent(result.colorAccuracy)) +
          metricMarkup("Композиция", percent(result.compositionAccuracy)) + "</div>";
        $("memory-next-step").textContent = memoryStep + 1 === memorySettings.steps ? "Итоги" : "Следующий шаг";
        $("review-selected-title").textContent = "Нажмите на фигуру в исходном поле";
        $("review-original-swatch").style.backgroundColor = "#ddd";
        $("review-rebuilt-swatch").style.backgroundColor = "#ddd";
        $("review-original-name").textContent = "Исходный цвет";
        $("review-rebuilt-name").textContent = "Ваш цвет";
        $("review-background-original-swatch").style.backgroundColor = "#ddd";
        $("review-background-rebuilt-swatch").style.backgroundColor = "#ddd";
        $("review-background-original-name").textContent = "Фон исходного поля";
        $("review-background-rebuilt-name").textContent = "Ваш фон";
      }

      function drawOverlay(canvas, targets, reconstructions) {
        var rect = canvas.getBoundingClientRect();
        var size = Math.max(1, Math.round(Math.min(rect.width || 320, rect.height || 320)));
        var ratio = window.devicePixelRatio || 1;
        canvas.width = size * ratio;
        canvas.height = size * ratio;
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        var context = canvas.getContext("2d");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.fillStyle = "#fff";
        context.fillRect(0, 0, size, size);
        targets.forEach(function (shape) { drawShape(context, shape, size, "outline-target", false); });
        reconstructions.forEach(function (shape) { drawShape(context, shape, size, "outline-rebuild", false); });
      }

      function inspectOriginalShape(event, canvas, result) {
        var field = Number(canvas.dataset.fieldIndex);
        var rect = canvas.getBoundingClientRect();
        var index = shapeAtPoint(result.targets[field], (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
        if (index < 0) {
          var targetBackground = result.targetBackgrounds[field];
          var rebuiltBackground = result.reconstructionBackgrounds[field];
          $("review-selected-title").textContent = "Поле " + (field + 1) + " · фон";
          $("review-background-original-swatch").style.backgroundColor = targetBackground;
          $("review-background-rebuilt-swatch").style.backgroundColor = rebuiltBackground;
          $("review-background-original-name").textContent = "Исходный фон: " + (memorySettings.palette === "bw" ? "белый" : namedColor(targetBackground));
          $("review-background-rebuilt-name").textContent = "Ваш фон: " + (memorySettings.palette === "bw" ? "белый" : namedColor(rebuiltBackground));
          return;
        }
        var target = result.targets[field][index];
        var reconstruction = result.reconstructions[field][result.matches[field][index]];
        var originalColor = target.color === "rgba(0, 0, 0, 0.48)" ? "#000000" : target.color;
        var rebuiltColor = reconstruction ? reconstruction.color : "#ffffff";
        $("review-selected-title").textContent = "Поле " + (field + 1) + " · фигура " + (index + 1);
        $("review-original-swatch").style.backgroundColor = originalColor;
        $("review-rebuilt-swatch").style.backgroundColor = rebuiltColor;
        $("review-original-name").textContent = "Исходный: " + (memorySettings.palette === "bw" ? "черный" : namedColor(originalColor));
        $("review-rebuilt-name").textContent = "Ваш: " + (memorySettings.palette === "bw" ? "черный" : namedColor(rebuiltColor));
      }

      function finishMemoryTraining() {
        var memoryAverage = average(memoryResults.map(function (result) { return result.memorySeconds; }));
        var reconstructionAverage = average(memoryResults.map(function (result) { return result.reconstructionSeconds; }));
        var colorAverage = average(memoryResults.map(function (result) { return result.colorAccuracy; }));
        var compositionAverage = average(memoryResults.map(function (result) { return result.compositionAccuracy; }));
        $("memory-total-stats").innerHTML =
          metricMarkup("Шагов", memoryResults.length + " / " + (memorySettings.steps || memoryResults.length)) +
          metricMarkup("Среднее запоминание", memoryAverage === null ? "—" : memoryAverage.toFixed(1) + " сек") +
          metricMarkup("Среднее восстановление", reconstructionAverage === null ? "—" : reconstructionAverage.toFixed(1) + " сек") +
          metricMarkup("Точность цвета", percent(memorySettings.palette === "bw" ? null : colorAverage)) +
          metricMarkup("Точность композиции", percent(compositionAverage));
        $("memory-results-table").innerHTML = memoryResults.map(function (result, index) {
          return "<tr><td>" + (index + 1) + "</td><td>" + result.memorySeconds.toFixed(1) + " сек</td><td>" +
            result.reconstructionSeconds.toFixed(1) + " сек</td><td>" + percent(result.colorAccuracy) + "</td><td>" +
            percent(result.compositionAccuracy) + "</td></tr>";
        }).join("");
        showPage("memory-results");
      }

      document.querySelectorAll(".shape-tool").forEach(function (button) {
        button.addEventListener("click", function () {
          selectedTool = button.dataset.shape;
          document.querySelectorAll(".shape-tool").forEach(function (tool) { tool.classList.toggle("active", tool === button); });
        });
      });

      $("color-model").addEventListener("change", function () {
        colorModel = $("color-model").value;
        updateEditorControls();
      });
      $("editor-color").addEventListener("input", function () {
        if (!currentShape() && selectedBackgroundField === null) return;
        setSelectedColor($("editor-color").value);
        updateEditorControls();
        renderEditorFields();
      });
      $("remove-shape").addEventListener("click", function () {
        if (!selectedShape) return;
        memoryReconstruction[selectedShape.field].splice(selectedShape.index, 1);
        selectedShape = null;
        draggedShape = null;
        updateEditorControls();
        renderEditorFields();
      });
      $("shape-width").addEventListener("input", function () {
        var shape = currentShape();
        if (!shape) return;
        shape.width = Number($("shape-width").value) / 100;
        $("shape-width-value").textContent = $("shape-width").value + "%";
        renderEditorFields();
      });
      $("shape-height").addEventListener("input", function () {
        var shape = currentShape();
        if (!shape) return;
        shape.height = Number($("shape-height").value) / 100;
        $("shape-height-value").textContent = $("shape-height").value + "%";
        renderEditorFields();
      });
      $("shape-rotation").addEventListener("input", function () {
        var shape = currentShape();
        if (!shape) return;
        shape.rotation = Number($("shape-rotation").value);
        $("shape-rotation-value").textContent = shape.rotation + "°";
        renderEditorFields();
      });
      $("memory-settings-form").addEventListener("submit", function (event) {
        event.preventDefault();
        try { startMemoryTraining(); }
        catch (error) { $("memory-settings-note").textContent = error.message; }
      });
      $("start-memory-settings").addEventListener("click", function () {
        $("memory-settings-note").textContent = "";
        showPage("memory-config");
      });
      ["memory-steps", "memory-fields", "memory-objects", "memory-palette", "memory-width-min", "memory-width-max", "memory-height-min", "memory-height-max"].forEach(function (id) {
        $(id).addEventListener("input", updateMemoryPreview);
        $(id).addEventListener("change", updateMemoryPreview);
      });
      $("memory-remember").addEventListener("click", beginReconstruction);
      $("memory-submit").addEventListener("click", submitReconstruction);
      $("memory-next-step").addEventListener("click", function () {
        memoryStep += 1;
        if (memoryStep >= memorySettings.steps) finishMemoryTraining();
        else beginMemoryStep();
      });
      $("memory-again").addEventListener("click", function () { showPage("memory-config"); });
      document.querySelectorAll(".memory-finish").forEach(function (button) {
        button.addEventListener("click", finishMemoryTraining);
      });

      $("start-settings").addEventListener("click", function () { showPage("config"); });
      $("open-history").addEventListener("click", function () { renderHistory(); showPage("history"); });
      document.querySelectorAll("[data-page]").forEach(function (button) {
        button.addEventListener("click", function () { showPage(button.dataset.page); });
      });
      settingsForm.addEventListener("submit", function (event) {
        event.preventDefault();
        try {
          startTraining();
        } catch (error) {
          showToast(error.message || "Проверьте параметры тренировки.");
        }
      });
      ["steps", "count-min", "count-max", "colors", "shape", "field-size", "object-size", "stroke", "delay"].forEach(function (id) {
        $(id).addEventListener("input", updateControls);
        $(id).addEventListener("change", updateControls);
      });
      $("finish-training").addEventListener("click", finishTraining);
      $("again").addEventListener("click", function () { showPage("config"); });
      $("results-history").addEventListener("click", function () { renderHistory(); showPage("history"); });

      document.addEventListener("keydown", function (event) {
        if ($("page-training").hidden || !$("countdown").hidden || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Enter") {
          event.preventDefault();
          submitAnswer();
          return;
        }
        if (event.key === "Backspace") {
          event.preventDefault();
          answer = answer.slice(0, -1);
          $("answer-value").textContent = answer;
          $("answer-label").textContent = "Сколько объектов?";
          return;
        }
        if (/^[0-9]$/.test(event.key) && answer.length < 3) {
          event.preventDefault();
          answer += event.key;
          $("answer-value").textContent = answer;
          $("answer-label").textContent = "Сколько объектов?";
        }
      });
      window.addEventListener("resize", function () {
        resizePreview();
        resizeTrainingField();
        updateMemoryPreview();
      });

      updateControls();
    }());
