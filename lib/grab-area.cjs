// Shared, pose-independent grab area; excludes the transparent window corners.
function grabArea(width,height,dynamic=false){const margin=dynamic?.02:.12;return {left:width*margin,right:width*(1-margin),top:height*.04,bottom:height*.99};}
function contains(area,x,y){return Number.isFinite(x)&&Number.isFinite(y)&&x>=area.left&&x<=area.right&&y>=area.top&&y<=area.bottom;}
module.exports={grabArea,contains};
