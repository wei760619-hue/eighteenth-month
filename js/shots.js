// 已經有專屬照片的回憶，由 tools/photos.py 產生
const SHOTS = {
  f1: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  f2: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  f3: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  f4: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  f5: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  m1: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  m2: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  m3: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  m4: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding',
  m5: '1 10 11city 11home 11learn 11social 11travel 11work 12 13 14 15 16 17 18 19 2 20 21 22 23 24 25 26 27 28 29 3 30 31 32 33 34 35 36 37 38 39 4 40 41 42 43 44 45 46 47 48 49 5 50 6 7 8 9 b1 b2 b3 b4 b5 b6 d1 d2 d3l d3w friend trip v1 v2 wedding'
};
