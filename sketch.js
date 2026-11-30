// SUNRISE/SUNSET. Copyright 2020. Richard Banks
// See: http://www.mrmatsumoto.com/experiments/Sunrise/index.html
// Sunrise/sunset times are calculated locally with SunCalc: https://github.com/mourner/suncalc
// Could also (eventually) use MapQuest to do a location lookup:
// https://developer.mapquest.com/documentation/geocoding-api/address/get/

//#region *** GLOBAL VARIABLES ***

var specialDays = [];
var eachDay = [];
var numberOfDays; // Days in the current year, set in setup()
var morningLimit = 4;
var eveningLimit = 22;
var latitude = 51.391924;
var longitude = -0.50365;
// Seattle lat=47.60357lng=-122.32945
var titleText = "CHERTSEY, SURREY, UK";
var subTitleText = "Sunrise & Sunsets in "; // Year is added in setup() from the data
var todaysDate;
var labelHeight = 0;
var dataWeather;
var weatherLoaded = false;
var offsetX = 100;
var daySeparation = 5;
var lineScale = 100;
var weatherScale = 9; // Pixels per degree. 9 is about the most that keeps the band inside the daylight bars
var hourSeconds = 60 * 60;
var sunriseHour = 0;
var sunsetHour = 0;
var noonPosition = (hourSeconds * 12) / lineScale;

// The chart is laid out at this size and scaled to fit the screen (see fitCanvas)
var chartWidth = 2000;
var chartHeight = 850;
var chartScale = 1;
var minChartScale = 0.6; // Below this the labels get too small to read, so the page scrolls instead
var chartMouseX = -1; // Mouse (or last tap) position in chart coordinates
var chartMouseY = -1;

// Colours
var colorBackground;
var colorHoursText;
var colorHoursLine;
var colorWeekdayLines;
var colorWeekendLines;
var colorHoverLine;
var colorDayEndDots;
var colorTempLabels;
var colorAvgDot;
var temperatureColours; // One colour per 5-degree section, hottest (35-40) first
var colorSecondaryText;
var colorTooltipBackground;
var colorTooltipText;
var colorNewMonthText;
var colorNewMonthLine;
var colorSunriseNewHourText;
var colorSunriseNewHourLine;
var colorSunsetNewHourText;
var colorSunsetNewHourLine;
var colorSpecialDayText;
var colorSpecialDayLine;
var colorTitleText;
var colorMaxTemp;
var colorMinTemp;
var colorAvgTemp;

// Text Sizes
// A clear size scale: title > months and temperatures > special days > hours and hour changes
var textSizeBody = 16;
var textSizeTitle = 36;
var textSizeSubTitle = 16;
var textSizeMonths = 14;
var textSizeTemperatures = 13;
var textSizeSpecialDay = 11;
var textSizeHours = 10;
var textSizeNewHour = 9;
var textSizeTooltip = 12;

// Line Weights
var strokeWeightMonth = 0.1;
var strokeWeightHours = 0.1;
var strokeWeightHoursNoon = 0.5;
var strokeWeightNewHourCircle = 1;
var strokeWeightSpecialDayCircle = 1;
var strokeWeightDefault = 3;
var strokeWeightSpecialDayConnectionLine = 0.5;
var strokeWeightNewHourConnectionLine = 0.5;

// Circle Sizes
var circleSizeSpecialDay = 6;
var circleSizeNewHour = 6;
var circleSizeDayEnd = 4;

//#endregion

// *** SETUP ***
// ---------------------------------

// Load the typical weather for each date of the year.
// Gets daily max/min/mean temperatures for the last few full years (weatherYears) from
// the free Open-Meteo historical API (https://open-meteo.com/en/docs/historical-weather-api)
// and averages them for each calendar date, including the days either side
// (weatherSmoothingDays) to smooth out the noise. Only recent years are used because
// temperatures are rising (about 0.45°C a decade here), so a longer average runs cold.
// dataWeather ends up keyed by "MM-DD", e.g. dataWeather["07-20"] = { max: 22.2, min: 13.8, avg: 18.2 }.
// The averages are kept in localStorage so they're only fetched once a year per location.
var weatherYears = 10;
var weatherSmoothingDays = 7;

function loadWeather() {
  var endYear = moment().year() - 1;
  var startYear = endYear - weatherYears + 1;
  var cacheKey =
    "sunriseWeather:" + latitude + "," + longitude + ":" + startYear + "-" + endYear +
    ":smooth" + weatherSmoothingDays;

  var cached = localStorage.getItem(cacheKey);
  if (cached) {
    dataWeather = JSON.parse(cached);
    weatherLoaded = true;
    return;
  }

  var url =
    "https://archive-api.open-meteo.com/v1/archive?latitude=" + latitude +
    "&longitude=" + longitude +
    "&start_date=" + startYear + "-01-01" +
    "&end_date=" + endYear + "-12-31" +
    "&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean" +
    "&timezone=auto";

  fetch(url)
    .then((response) => response.json())
    .then((json) => {
      var daily = json.daily;
      var totals = {};
      for (let i = 0; i < daily.time.length; i++) {
        var max = daily.temperature_2m_max[i];
        var min = daily.temperature_2m_min[i];
        var avg = daily.temperature_2m_mean[i];
        if (max === null || min === null || avg === null) continue;
        var key = daily.time[i].slice(5); // "YYYY-MM-DD" -> "MM-DD"
        totals[key] = totals[key] || { max: 0, min: 0, avg: 0, count: 0 };
        totals[key].max += max;
        totals[key].min += min;
        totals[key].avg += avg;
        totals[key].count++;
      }

      // Every "MM-DD" in calendar order (2024 is a leap year, so 02-29 is included)
      var dates = [];
      for (let day = moment("2024-01-01"); day.year() === 2024; day.add(1, "day")) {
        dates.push(day.format("MM-DD"));
      }

      // Average each date together with the days either side, wrapping round the
      // year end. Totals are pooled, so 02-29 (fewer samples) gets weighted fairly.
      var averages = {};
      for (let i = 0; i < dates.length; i++) {
        var pooled = { max: 0, min: 0, avg: 0, count: 0 };
        for (let j = -weatherSmoothingDays; j <= weatherSmoothingDays; j++) {
          var t = totals[dates[(i + j + dates.length) % dates.length]];
          if (!t) continue;
          pooled.max += t.max;
          pooled.min += t.min;
          pooled.avg += t.avg;
          pooled.count += t.count;
        }
        if (pooled.count === 0) continue;
        averages[dates[i]] = {
          max: pooled.max / pooled.count,
          min: pooled.min / pooled.count,
          avg: pooled.avg / pooled.count,
        };
      }

      dataWeather = averages;
      weatherLoaded = true;
      localStorage.setItem(cacheKey, JSON.stringify(averages));
    })
    .catch((error) => console.error("Couldn't load weather data", error));
}

function setup() {
  // Get the sunrise/Sunset details based on the latitude and longitude of Chertsey
  frameRate(30);
  createCanvas(chartWidth, chartHeight).parent(select("main"));
  fitCanvas();

  todaysDate = moment();

  //#region Colors
  // A dark "night" background with faint warm "daylight" bars, so the temperature colours stand out
  colorBackground = color("#0e1a2b");
  colorTitleText = color("#e8eef5");
  colorSecondaryText = color(232, 238, 245, 150); // Hours and subtitle: quieter than the main labels
  colorHoursText = colorSecondaryText;
  colorHoursLine = color(255, 255, 255, 90);
  colorWeekdayLines = color(255, 236, 160, 10);
  colorWeekendLines = color(255, 236, 160, 10);
  colorHoverLine = color("gold"); // Column under the mouse
  colorDayEndDots = color(255, 220, 120, 130); // Dots at sunrise and sunset
  colorTooltipBackground = color(20, 40, 70, 230);
  colorTooltipText = color("white");
  colorNewMonthText = color("#e8eef5");
  colorNewMonthLine = color("#e8eef5");
  colorSunriseNewHourText = color("#ffd166");
  colorSunriseNewHourLine = color("#ffd166");
  colorSunsetNewHourText = colorSunriseNewHourText;
  colorSunsetNewHourLine = colorSunriseNewHourLine;
  colorSpecialDayText = color("#8ecae6");
  colorSpecialDayLine = color("#8ecae6");
  colorTodayLine = color("red");
  colorAvgDot = color("white");
  colorTempLabels = color("#e8eef5");
  // One colour per 5-degree section, hottest (35-40) first. Warm colours are saturated,
  // cold ones pale, so they all stand out against the dark background.
  temperatureColours = ["#d7191c", "#f0532b", "#fd8d3c", "#fdc04d", "#fee867", "#b8e186", "#66c2a4", "#9ecae1", "#c6dbef", "#f0f0ff"];
  //#endregion

  //#region Special Days
  //Set up special days ✨⛪★☃ https://www.utf8icons.com/subsets/miscellaneous-symbols
  specialDays.push(new specialDay("09-29", "Michaelmas", "🕭", 35));
  specialDays.push(new specialDay("03-25", "Lady Day", "🕭", 35));
  specialDays.push(new specialDay("06-20", "Summer Solstice", "★", null));
  specialDays.push(new specialDay("12-21", "Winter Solstice", "★", 25));
  specialDays.push(new specialDay("03-20", "Spring Equinox", "★", 25));
  specialDays.push(new specialDay("09-22", "Vernal Equinox", "★", 12));
  specialDays.push(new specialDay("12-25", "Christmas Day", "☃", 70));
  specialDays.push(new specialDay("12-19", "Sunday Before Christmas", "☃", 55));
  specialDays.push(new specialDay("01-03", "Sarah", "♫", 40));
  specialDays.push(new specialDay("01-11", "Meg", "♫", 25));
  specialDays.push(new specialDay("02-20", "Malcolm", "♫", 25));
  specialDays.push(new specialDay("04-20", "Richard", "♫", 20));
  specialDays.push(new specialDay("07-18", "Shannon", "♫", 25));
  specialDays.push(new specialDay("12-19", "Maddie", "♫", 40));
  specialDays.push(new specialDay("02-14", "Valentine", "♡", 60));
  specialDays.push(new specialDay("02-02", "Groundhog Day", "🐿", 40));
  specialDays.push(new specialDay("07-04", "July 4th", "⚐", 40));
  //#endregion

  // Calculate sunrise/sunset for every day of the year from January 1st,
  // locally with SunCalc (https://github.com/mourner/suncalc).
  // Use midday so SunCalc picks the right day's sunrise and sunset.
  numberOfDays = moment().isLeapYear() ? 366 : 365;
  for (let i = 1; i <= numberOfDays; i++) {
    var date = moment().dayOfYear(i).hour(12).minute(0).second(0).toDate();
    var times = SunCalc.getTimes(date, latitude, longitude);
    eachDay.push(new dayData(times.sunrise, times.sunset));
  }

  // Show the year the data is for in the subtitle
  subTitleText += eachDay[0].sunrise.year();

  // Start loading the weather; the chart draws without it until it arrives
  loadWeather();

  // On a small screen the chart is wider than the window, so start with today in view
  scrollToToday();
}

// Scale the chart to the window. If the whole chart fits at a readable size (desktop),
// show all of it. Otherwise (phones) fit it to the window height and let the page scroll
// sideways, but never so small the labels can't be read.
function fitCanvas() {
  var fitAll = Math.min(windowWidth / chartWidth, windowHeight / chartHeight);
  if (fitAll >= minChartScale) {
    chartScale = Math.min(fitAll, 1);
  } else {
    chartScale = constrain(windowHeight / chartHeight, minChartScale, 1);
  }
  resizeCanvas(Math.round(chartWidth * chartScale), Math.round(chartHeight * chartScale));
}

function windowResized() {
  fitCanvas();
}

function scrollToToday() {
  var todayX = (offsetX + (todaysDate.dayOfYear() - 1) * daySeparation) * chartScale;
  if (width > windowWidth) {
    // Wait for the page to lay out the resized canvas before scrolling
    setTimeout(() => select("main").elt.scrollTo(Math.max(0, todayX - windowWidth / 2), 0), 100);
  }
}

// *** DRAW ***
//------------------------------------------

function draw() {
  background(colorBackground);
  chartMouseX = mouseX / chartScale;
  chartMouseY = mouseY / chartScale;
  push();
  scale(chartScale);
  var numberOfElement = 0;

  // Left edge of the part of the chart on screen. When the chart scrolls (on phones),
  // the title and hour labels stay at this edge so they're always visible.
  var viewLeft = select("main").elt.scrollLeft / chartScale;

  //Draw title
  noStroke();
  fill(colorTitleText);
  textAlign(LEFT, CENTER);
  textSize(textSizeTitle);
  textStyle(BOLD);
  // Shrink the title if it's wider than the screen (narrow phones)
  var titleRoom = windowWidth / chartScale - 80;
  if (textWidth(titleText) > titleRoom) {
    textSize((textSizeTitle * titleRoom) / textWidth(titleText));
  }
  text(titleText, viewLeft + 60, 55);
  textStyle(NORMAL);

  //Draw Sub Title
  noStroke();
  fill(colorSecondaryText);
  textSize(textSizeSubTitle);
  text(subTitleText, viewLeft + 60, 90);

  //draw horizontal timelines (their labels are drawn after the days, in drawHourLabels)
  for (let i = morningLimit; i < eveningLimit + 1; i++) {
    var hourLineY = (hourSeconds * i) / lineScale;
    stroke(colorHoursLine);
    if (i === 12) {
      strokeWeight(strokeWeightHoursNoon);
    } else {
      strokeWeight(strokeWeightHours);
    }
    line(50, hourLineY, chartWidth, hourLineY);
  }


  // Which day's column is the mouse over? (-1 if none)
  var hoveredDay = -1;
  if (chartMouseY >= 0 && chartMouseY <= chartHeight) {
    var mouseDay = Math.round((chartMouseX - offsetX) / daySeparation);
    if (mouseDay >= 0 && mouseDay < eachDay.length) {
      hoveredDay = mouseDay;
    }
  }

  //Repeat for each day
  eachDay.forEach((element) => {
    var elementX = numberOfElement * daySeparation + offsetX;

    // Figure out the time of the sunrise and sunset in seconds 
    var sunriseSeconds =
      element.sunrise.hours() * 3600 +
      element.sunrise.minutes() * 60 +
      element.sunrise.seconds();
    var sunsetSeconds =
      element.sunset.hours() * 3600 +
      element.sunset.minutes() * 60 +
      element.sunset.seconds();

    //Is today the beginning of a new month? If so, mark it
    var dayOfTheMonth = element.sunrise.date();
    if (dayOfTheMonth === 1) {
      stroke(colorNewMonthLine);
      strokeWeight(strokeWeightMonth);
      ellipse(elementX, (hourSeconds * 12) / lineScale, 3);
      line(
        elementX,
        (hourSeconds * 22.1) / lineScale,
        elementX,
        (hourSeconds * 3.9) / lineScale
      );

      noStroke();
      fill(colorNewMonthText);
      textAlign(CENTER, BOTTOM);
      textSize(textSizeMonths);
      textStyle(BOLD);
      text(
        element.sunrise.format("MMM").toUpperCase(),
        elementX,
        (hourSeconds * 3.8) / lineScale
      );
      textStyle(NORMAL);
    }

    //Draw default line for this day
    strokeWeight(strokeWeightDefault);

    // Is it a Saturday or Sunday? If so, make the bars a different colour
    var dayOfTheWeek = element.sunrise.day();

    if (numberOfElement === hoveredDay) {
      stroke(colorHoverLine);
    } else if (
      element.sunrise.format("YYYY MM DD") === todaysDate.format("YYYY MM DD")
    ) {
      stroke(colorTodayLine);
    } else if (dayOfTheWeek === 0 || dayOfTheWeek === 6) {
      stroke(colorWeekendLines);
    } else {
      stroke(colorWeekdayLines);
    }

    // Draw vertical lines for sunrise/sunset period
    line(
      elementX,
      sunriseSeconds / lineScale,
      elementX,
      sunsetSeconds / lineScale
    );

    // Mark the sunrise and sunset ends of the bar with a dot
    noStroke();
    fill(colorDayEndDots);
    circle(elementX, sunriseSeconds / lineScale, circleSizeDayEnd);
    circle(elementX, sunsetSeconds / lineScale, circleSizeDayEnd);

    // SUNRISE?
    // Is today's sunrise in a new hour? If so, mark the day of the month
    if (sunriseHour != element.sunrise.hour() && numberOfElement != 0) {
      stroke(colorBackground);
      fill(colorSunriseNewHourLine);
      strokeWeight(strokeWeightNewHourCircle);
      circle(elementX, sunriseSeconds / lineScale, circleSizeNewHour);

      noStroke();
      fill(colorSunriseNewHourText);
      textAlign(CENTER, BOTTOM);
      textSize(textSizeNewHour);
      var newY = sunriseSeconds / lineScale - 5;
      text("☀ " + element.sunrise.format("Do"), elementX, newY);

      stroke(colorSunriseNewHourLine);
      strokeWeight(strokeWeightNewHourConnectionLine);
      line(elementX, sunriseSeconds / lineScale, elementX, newY);

      sunriseHour = element.sunrise.hour();
    } else {
      sunriseHour = element.sunrise.hour();
    }

    // SUNSET?
    // Is today's sunset in a new hour? If so, mark the day of the month
    if (sunsetHour != element.sunset.hour() && numberOfElement != 0) {
      stroke(colorBackground);
      fill(colorSunsetNewHourLine);
      strokeWeight(strokeWeightNewHourCircle);
      circle(elementX, sunsetSeconds / lineScale, circleSizeNewHour);

      noStroke();
      fill(colorSunsetNewHourText);
      textAlign(CENTER, TOP);
      textSize(textSizeNewHour);
      text(
        "☽ " + element.sunset.format("Do"),
        elementX,
        sunsetSeconds / lineScale + 8
      );

      stroke(colorSunriseNewHourLine);
      strokeWeight(strokeWeightNewHourConnectionLine);
      line(
        elementX,
        sunsetSeconds / lineScale,
        elementX,
        sunsetSeconds / lineScale + 7
      );

      sunsetHour = element.sunset.hour();
    } else {
      sunsetHour = element.sunset.hour();
    }

    // SPECIAL?
    // Is today a special day? If so, mark it with the special day attributes
    specialDays.forEach((elementSpecialDay) => {
      if (element.sunset.format("MM-DD") === elementSpecialDay.date) {
        stroke(colorBackground);
        fill(colorSpecialDayLine);
        strokeWeight(strokeWeightSpecialDayCircle);
        circle(elementX, sunriseSeconds / lineScale, circleSizeSpecialDay);

        noStroke();
        fill(colorSpecialDayText);
        textAlign(CENTER, BOTTOM);
        textSize(textSizeSpecialDay);
        var newY = sunriseSeconds / lineScale - elementSpecialDay.offset;
        text(
          elementSpecialDay.icon + " " + elementSpecialDay.name,
          elementX,
          newY
        );

        stroke(colorSpecialDayLine);
        strokeWeight(strokeWeightSpecialDayConnectionLine);
        line(elementX, sunriseSeconds / lineScale, elementX, newY);
      }
    });

    // WEATHER
    // Draw the typical temperatures for this date
    // (Skip dates with no data, otherwise the error stops the draw loop)
    var weatherToday = weatherLoaded && dataWeather[element.sunrise.format("MM-DD")];
    if (weatherToday) {
      drawWeatherBands(weatherToday.max, weatherToday.min, weatherToday.avg, elementX);
    }

    numberOfElement++;
  });

  // Temperature scale at the start, middle and end of the chart
  var middle = Math.floor(eachDay.length / 2);
  drawTemperatureScale(0, LEFT);
  drawTemperatureScale(middle, LEFT);
  drawTemperatureScale(eachDay.length - 1, RIGHT);

  drawHourLabels(viewLeft);

  if (hoveredDay >= 0) {
    drawTooltip(eachDay[hoveredDay]);
  }
  pop();
}

// Draw 0°C, 10°C and 20°C labels on a day's bar, with a tick and an outline so they
// read over the temperature bars. Labels that would be above sunrise are skipped.
// align is LEFT (text to the right of the tick) or RIGHT (text to the left).
function drawTemperatureScale(dayIndex, align) {
  var day = eachDay[dayIndex];
  var x = offsetX + dayIndex * daySeparation;
  var sunriseY = (day.sunrise.hours() * 3600 + day.sunrise.minutes() * 60) / lineScale;
  var textX = align === LEFT ? x + 6 : x - 6;

  textSize(textSizeTemperatures);
  textAlign(align, CENTER);
  for (let temp = 0; temp <= 20; temp += 10) {
    var y = noonPosition - temp * weatherScale;
    if (y < sunriseY + 10) continue;
    stroke(colorTempLabels);
    strokeWeight(1);
    line(x - 3, y, x + 3, y);
    stroke(colorBackground);
    strokeWeight(3);
    fill(colorTempLabels);
    text(temp + "°C", textX, y);
  }
  noStroke();
}

// Hour labels down the left edge of the screen. When the chart has scrolled, they sit
// on a strip of background so they read over the days underneath.
function drawHourLabels(viewLeft) {
  if (viewLeft > 0) {
    noStroke();
    fill(red(colorBackground), green(colorBackground), blue(colorBackground), 220);
    rect(viewLeft, (hourSeconds * (morningLimit - 0.5)) / lineScale, 50,
      (hourSeconds * (eveningLimit - morningLimit + 1)) / lineScale);
  }
  noStroke();
  fill(colorHoursText);
  textAlign(RIGHT, CENTER);
  textSize(textSizeHours);
  for (let i = morningLimit; i < eveningLimit + 1; i++) {
    text(str_pad_left(i, 0, 2) + ":00", viewLeft + 45, (hourSeconds * i) / lineScale);
  }
}

// Show the date, sunrise/sunset and typical temperatures for the day under the mouse
function drawTooltip(day) {
  var lines = [
    day.sunrise.format("ddd D MMM"),
    "Sunrise " + day.sunrise.format("HH:mm") + "   Sunset " + day.sunset.format("HH:mm"),
  ];
  var weather = weatherLoaded && dataWeather[day.sunrise.format("MM-DD")];
  if (weather) {
    lines.push("Max " + weather.max.toFixed(1) + " ℃   Min " + weather.min.toFixed(1) + " ℃");
  }

  textSize(textSizeTooltip);
  var lineHeight = textSizeTooltip + 4;
  var padding = 8;
  var boxWidth = Math.max(...lines.map((l) => textWidth(l))) + padding * 2;
  var boxHeight = lines.length * lineHeight + padding * 2;

  // The part of the chart that's on screen (less than all of it when the page scrolls)
  var scroller = select("main").elt;
  var visibleLeft = scroller.scrollLeft / chartScale;
  var visibleRight = Math.min(chartWidth, (scroller.scrollLeft + scroller.clientWidth) / chartScale);
  var visibleTop = scroller.scrollTop / chartScale;
  var visibleBottom = Math.min(chartHeight, (scroller.scrollTop + scroller.clientHeight) / chartScale);

  // Sit to the right of the mouse, or the left if it would go off screen
  var boxX = chartMouseX + 15;
  if (boxX + boxWidth > visibleRight) boxX = chartMouseX - 15 - boxWidth;
  boxX = Math.max(boxX, visibleLeft);
  var boxY = constrain(chartMouseY - boxHeight / 2, visibleTop, visibleBottom - boxHeight);

  stroke(colorHoverLine);
  strokeWeight(1);
  fill(colorTooltipBackground);
  rect(boxX, boxY, boxWidth, boxHeight, 4);

  noStroke();
  fill(colorTooltipText);
  textAlign(LEFT, TOP);
  for (let i = 0; i < lines.length; i++) {
    text(lines[i], boxX + padding, boxY + padding + i * lineHeight);
  }
}

// *** EVENTS ***
// --------------------------------------------------

// EVENT keyReleased
function keyReleased() {
  // Save the page as an image if the user hits the S key
  if (key == "s" || key == "S") saveCanvas("flocking", "png");
}

// *** UTILITIES ***
// ------------------------------------------

// Figure out the weather bands of colour based on the maximum and minimum temperature for the day
function drawWeatherBands(max, min, avg, x) {
  var coloursSection = temperatureColours;
  var currentTemp = 40.0;

  // Each day's temperatures are a thin bar on top of that day's bar
  strokeCap(SQUARE);
  strokeWeight(strokeWeightDefault);
  noFill();
  for (var section = 0; section < 10; section++) {
    // The part of this 5-degree section that falls between min and max
    var top = Math.min(max, currentTemp);
    var bottom = Math.max(min, currentTemp - 5.0);
    if (top > bottom) {
      stroke(coloursSection[section]);
      line(x, noonPosition - top * weatherScale, x, noonPosition - bottom * weatherScale);
    }
    currentTemp = currentTemp - 5.0;
  }
  strokeCap(ROUND);

  // Average temperature
  fill(colorAvgDot);
  noStroke();
  ellipse(x, noonPosition - avg * weatherScale, 3);
}

// Convert seconds into well formatted hours, minutes and seconds (HH:MM:SS) 
function secondsToHoursMinutesSeconds(differenceInSeconds) {
  var hours = Math.floor(differenceInSeconds / 3600);
  var minutes = Math.floor((differenceInSeconds - hours * 3600) / 60);
  var seconds = differenceInSeconds - minutes * 60 - hours * 3600;

  var hoursMinutesSeconds =
    "" +
    str_pad_left(hours, "0", 2) +
    ":" +
    str_pad_left(minutes, "0", 2) +
    ":" +
    str_pad_left(seconds, "0", 2);
  return hoursMinutesSeconds;
}

// Pad out a string the way you want it e.g. convert 1 to 0001 
function str_pad_left(string, pad, length) {
  // From https://stackoverflow.com/questions/3733227/javascript-seconds-to-minutes-and-seconds
  return (new Array(length + 1).join(pad) + string).slice(-length);
}

// *** CLASSES ***
// -------------------------------------------

// CLASS dayData
class dayData {
  constructor(sunrise, sunset) {
    this.sunrise = moment(sunrise); // See: https://momentjs.com/docs/
    this.sunset = moment(sunset);

    //var sunriseYear = this.sunrise.prototype.getFullYear();
    this.dayLength = (this.sunset - this.sunrise) / 1000;
  }
}

// CLASS specialDay
class specialDay {
  constructor(date, name, icon, offset) {
    this.date = date;
    this.name = name;
    this.icon = icon;
    if (offset === null) {
      this.offset = 5;
    } else {
      this.offset = offset;
    }
  }
}
